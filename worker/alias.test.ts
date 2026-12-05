// Uma caixa de e-mail, uma conta: +alias e os pontos do Gmail não viram contas novas (revisão de segurança
// da Live 10). Unitários da chaveDaConta (worker/cripto.ts) e o fluxo /api/entrar + /api/verificar pelo
// Worker de verdade, com D1 local descartável (como o admin.test.ts), Turnstile e Resend falsos. Rodar: npm test

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, mock, test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import { chaveDaConta } from './cripto.ts';
import worker from './index.ts';

test('chaveDaConta: Gmail sem pontos e sem +alias, googlemail é gmail', () => {
  assert.equal(chaveDaConta('fulano@gmail.com'), 'fulano@gmail.com');
  assert.equal(chaveDaConta('f.ulano@gmail.com'), 'fulano@gmail.com');
  assert.equal(chaveDaConta('fulano+votos@gmail.com'), 'fulano@gmail.com');
  assert.equal(chaveDaConta('f.u.lano+a+b@gmail.com'), 'fulano@gmail.com');
  assert.equal(chaveDaConta('fu.lano+1@googlemail.com'), 'fulano@gmail.com');
});

test('chaveDaConta: +alias sai nos provedores conhecidos, mas os pontos ficam', () => {
  assert.equal(chaveDaConta('fulano+1@outlook.com'), 'fulano@outlook.com');
  assert.equal(chaveDaConta('fulano+1@hotmail.com'), 'fulano@hotmail.com');
  assert.equal(chaveDaConta('fulano+x@icloud.com'), 'fulano@icloud.com');
  assert.equal(chaveDaConta('fulano+x@proton.me'), 'fulano@proton.me');
  assert.equal(chaveDaConta('f.ulano@outlook.com'), 'f.ulano@outlook.com');
});

test('chaveDaConta: domínio qualquer fica como está (a+b@empresa pode ser outra pessoa)', () => {
  assert.equal(chaveDaConta('a+b@empresa.com.br'), 'a+b@empresa.com.br');
  assert.equal(chaveDaConta('f.ulano@empresa.com'), 'f.ulano@empresa.com');
});

test('chaveDaConta: casos de borda não somem com o nome', () => {
  assert.equal(chaveDaConta('+tag@gmail.com'), '+tag@gmail.com'); // nada antes do +
  assert.equal(chaveDaConta('...@gmail.com'), '...@gmail.com'); // só pontos
  assert.equal(chaveDaConta('sem-arroba'), 'sem-arroba');
});

// ---- Fluxo pelo Worker ----

const BASE = 'https://eddwan.com';
let pasta: string;
let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
let enviados: { para: string[]; codigo: string }[] = [];
let ip = 0;

async function pedir(caminho: string, corpo: unknown) {
  // Um IP por pedido: o limite por IP (5 por minuto) não entra nestes testes
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': `203.0.113.${++ip}` };
  const request = new Request(`${BASE}${caminho}`, { method: 'POST', headers, body: JSON.stringify(corpo) });
  const resposta = await worker.fetch!(request as never, env, proxy.ctx as never);
  return { status: resposta.status, cabecalhos: resposta.headers, corpo: (await resposta.json()) as Record<string, any> };
}
const entrar = (email: string) => pedir('/api/entrar', { email, turnstile: 'token-de-teste' });
const contar = async (sql: string) => (await env.DB.prepare(sql).first<{ n: number }>())!.n;

before(async () => {
  pasta = mkdtempSync(join(tmpdir(), 'eddwan-alias-'));
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'eddwan-votos', '--local', '--persist-to', pasta], {
    stdio: 'ignore',
  });
  proxy = await getPlatformProxy<Env>({ persist: { path: join(pasta, 'v3') } });
  (globalThis as any).caches ??= proxy.caches;
  env = {
    ...proxy.env,
    EMAIL_MODO: 'resend',
    RESEND_API_KEY: 're_teste',
    TURNSTILE_SECRET: 'segredo-de-teste',
    EMAIL_PEPPER: 'f'.repeat(64),
  };
  // O /api/verificar usa crypto.subtle.timingSafeEqual, que é do runtime dos Workers e não existe no Node:
  // aqui ele vira o timingSafeEqual do node:crypto (mesma semântica: compara em tempo constante)
  (crypto.subtle as any).timingSafeEqual ??= (a: ArrayBufferView, b: ArrayBufferView) =>
    timingSafeEqual(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
  // Turnstile sempre passa; o "Resend" guarda para quem foi e qual código
  mock.method(globalThis, 'fetch', async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = String(entrada);
    if (url.includes('challenges.cloudflare.com')) return Response.json({ success: true });
    if (url === 'https://api.resend.com/emails') {
      const corpo = JSON.parse(String(init?.body));
      enviados.push({ para: corpo.to, codigo: /(\d{6})/.exec(corpo.text)![1] });
      return Response.json({ id: 'x' });
    }
    throw new Error(`fetch inesperado: ${url}`);
  });
  mock.method(console, 'log', () => {});
  mock.method(console, 'warn', () => {});
});

after(async () => {
  mock.restoreAll();
  await proxy?.dispose();
  if (pasta) rmSync(pasta, { recursive: true, force: true });
});

test('o código vai para o endereço digitado, e outro alias da mesma caixa entra na mesma conta', async () => {
  const pedido = await entrar('  F.ulano+Votos@Gmail.com ');
  assert.equal(pedido.status, 200);
  // Para onde foi: o endereço digitado (só sem espaços e em minúsculas), não a chave da conta
  assert.deepEqual(enviados.at(-1)!.para, ['f.ulano+votos@gmail.com']);

  // Outro jeito de escrever a mesma caixa usa o código e cria a conta
  const verificado = await pedir('/api/verificar', { email: 'fulano@googlemail.com', codigo: enviados.at(-1)!.codigo });
  assert.equal(verificado.status, 200);
  assert.match(verificado.cabecalhos.get('Set-Cookie') ?? '', /^__Host-sessao=/);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM usuarios'), 1);

  // De novo, por um terceiro alias: a mesma conta, nenhuma nova
  await entrar('fulano+outro@gmail.com');
  const deNovo = await pedir('/api/verificar', { email: 'fu.la.no@gmail.com', codigo: enviados.at(-1)!.codigo });
  assert.equal(deNovo.status, 200);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM usuarios'), 1);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM sessoes'), 2);
});

test('o limite de 3 códigos por hora conta todos os aliases da mesma caixa', async () => {
  for (const email of ['fulano+a@gmail.com', 'f.ulano+b@gmail.com', 'fulano@googlemail.com']) {
    assert.equal((await entrar(email)).status, 200, email);
  }
  const quarto = await entrar('fulano+d@gmail.com');
  assert.equal(quarto.status, 429);
});

test('em domínio qualquer, a+b@ e a@ continuam contas diferentes', async () => {
  const antes = await contar('SELECT COUNT(DISTINCT email_hmac) AS n FROM codigos');
  await entrar('a+b@empresa.com.br');
  await entrar('a@empresa.com.br');
  assert.equal(await contar('SELECT COUNT(DISTINCT email_hmac) AS n FROM codigos'), antes + 2);
  assert.deepEqual(enviados.at(-2)!.para, ['a+b@empresa.com.br']);
});
