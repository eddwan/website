// Testes do DELETE /api/eu (apagar a conta, issue #25), passando pelo fetch do Worker de verdade.
// O banco é um D1 local descartável numa pasta temporária (as migrações de migrations/ rodam antes),
// pelo getPlatformProxy do wrangler, como no admin.test.ts. Rodar: npm test
// Também prova que o D1 aplica as chaves estrangeiras: sessões, votos, sugestões e envios_sugestao
// saem só pelo ON DELETE CASCADE (a rota apaga só codigos e usuarios).

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, mock, test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import { gerarToken, sha256 } from './cripto.ts';
import worker from './index.ts';

const BASE = 'https://eddwan.com';
const COOKIE = '__Host-sessao';
const APAGA = 1; // quem apaga a conta
const FICA = 2; // outra pessoa, que não pode perder nada
const REPO_VOTADO = 'reactive-resume/reactive-resume'; // candidato da rodada 1 (migração 0004)
const REPO_SUGERIDO = 'dono/aprovado'; // sugestão de APAGA que já virou candidato

let pasta: string;
let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
let tokenApaga: string;
let tokenFica: string;
let logs: string[] = [];

async function pedir(caminho: string, opcoes: { metodo?: string; token?: string; origem?: string } = {}) {
  const headers = new Headers();
  if (opcoes.token) headers.set('Cookie', `${COOKIE}=${opcoes.token}`);
  if (opcoes.origem) headers.set('Origin', opcoes.origem);
  const request = new Request(`${BASE}${caminho}`, { method: opcoes.metodo ?? 'GET', headers });
  const resposta = await worker.fetch!(request as never, env, proxy.ctx as never);
  return { status: resposta.status, cabecalhos: resposta.headers, corpo: (await resposta.json()) as Record<string, any> };
}

async function contar(sql: string, ...valores: unknown[]): Promise<number> {
  return (await env.DB.prepare(sql).bind(...valores).first<{ n: number }>())!.n;
}

async function votosDoPlacar(repo: string): Promise<number> {
  const { corpo } = await pedir('/api/votacao');
  return corpo.candidatos.find((c: { repo: string }) => c.repo === repo).votos;
}

before(async () => {
  pasta = mkdtempSync(join(tmpdir(), 'eddwan-conta-'));
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'eddwan-votos', '--local', '--persist-to', pasta], {
    stdio: 'ignore',
  });
  proxy = await getPlatformProxy<Env>({ persist: { path: join(pasta, 'v3') } });
  (globalThis as any).caches ??= proxy.caches;
  env = proxy.env;
  for (const nivel of ['log', 'warn', 'error'] as const) {
    mock.method(console, nivel, (...args: unknown[]) => logs.push(args.map(String).join(' ')));
  }

  tokenApaga = gerarToken();
  tokenFica = gerarToken();
  const agora = Math.floor(Date.now() / 1000);
  const depois = agora + 3600;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO usuarios (id, email_hmac, criado_em) VALUES (?, ?, ?), (?, ?, ?)').bind(
      APAGA, 'hmac-apaga', agora, FICA, 'hmac-fica', agora,
    ),
    env.DB.prepare('INSERT INTO sessoes (token_hash, usuario_id, expira_em, criado_em) VALUES (?, ?, ?, ?), (?, ?, ?, ?)').bind(
      await sha256(tokenApaga), APAGA, depois, agora, await sha256(tokenFica), FICA, depois, agora,
    ),
    env.DB.prepare(
      "INSERT INTO codigos (email_hmac, codigo_hash, expira_em, criado_em) VALUES ('hmac-apaga', 'x', ?1, ?2), ('hmac-fica', 'y', ?1, ?2)",
    ).bind(depois, agora),
    // As duas pessoas votam no mesmo candidato; APAGA também vota em outro
    env.DB.prepare('INSERT INTO votos (rodada_id, repo, usuario_id, criado_em) VALUES (1, ?1, ?2, ?4), (1, ?1, ?3, ?4)').bind(
      REPO_VOTADO, APAGA, FICA, agora,
    ),
    env.DB.prepare("INSERT INTO votos (rodada_id, repo, usuario_id, criado_em) VALUES (1, 'liketrek/TREK', ?, ?)").bind(APAGA, agora),
    // Sugestão de APAGA aprovada e já candidata na rodada 1 (como o aprovar faz), e uma pendente
    env.DB.prepare(
      `INSERT INTO sugestoes (repo, nome, usuario_id, motivo, licenca, estrelas, ultimo_commit, status, resumo, revisado_em, criado_em)
       VALUES (?1, 'Dono/Aprovado', ?2, 'motivo', 'MIT', 10, ?3, 'aprovada', 'Resumo.', ?3, ?3),
              ('dono/pendente', 'Dono/Pendente', ?2, 'motivo', 'MIT', 10, ?3, 'pendente', NULL, NULL, ?3)`,
    ).bind(REPO_SUGERIDO, APAGA, agora),
    env.DB.prepare(
      "INSERT INTO repositorios (rodada_id, repo, nome, url, resumo, criado_em) VALUES (1, ?, 'Aprovado', 'https://github.com/Dono/Aprovado', 'Resumo.', ?)",
    ).bind(REPO_SUGERIDO, agora),
    env.DB.prepare('INSERT INTO votos (rodada_id, repo, usuario_id, criado_em) VALUES (1, ?, ?, ?)').bind(REPO_SUGERIDO, FICA, agora),
    env.DB.prepare('INSERT INTO envios_sugestao (usuario_id, criado_em) VALUES (?1, ?3), (?1, ?3), (?2, ?3)').bind(APAGA, FICA, agora),
  ]);
});

after(async () => {
  mock.restoreAll();
  await proxy?.dispose();
  if (pasta) rmSync(pasta, { recursive: true, force: true });
});

test('o D1 local aplica as chaves estrangeiras', async () => {
  const linha = await env.DB.prepare('PRAGMA foreign_keys').first<{ foreign_keys: number }>();
  assert.equal(linha?.foreign_keys, 1);
});

test('DELETE /api/eu sem sessão: 401 e nada some', async () => {
  const { status, corpo } = await pedir('/api/eu', { metodo: 'DELETE' });
  assert.equal(status, 401);
  assert.equal(corpo.ok, false);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM usuarios'), 2);
});

test('DELETE /api/eu com token que não é sessão: 401', async () => {
  const { status } = await pedir('/api/eu', { metodo: 'DELETE', token: gerarToken() });
  assert.equal(status, 401);
});

test('DELETE /api/eu de outro site (Origin de fora): 403 e nada some', async () => {
  const { status } = await pedir('/api/eu', { metodo: 'DELETE', token: tokenApaga, origem: 'https://malicioso.example' });
  assert.equal(status, 403);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM usuarios WHERE id = ?', APAGA), 1);
});

test('DELETE /api/eu com sessão: apaga a conta e tudo dela, e o placar muda', async () => {
  // Placar antes (e no cache): 2 votos no candidato que as duas pessoas votaram
  assert.equal(await votosDoPlacar(REPO_VOTADO), 2);
  assert.equal(await votosDoPlacar('liketrek/TREK'), 1);
  logs = [];

  const { status, cabecalhos, corpo } = await pedir('/api/eu', { metodo: 'DELETE', token: tokenApaga });
  assert.equal(status, 200);
  assert.deepEqual(corpo, { ok: true });
  assert.equal(cabecalhos.get('X-Content-Type-Options'), 'nosniff');
  // Cookie de sessão apagado
  assert.match(cabecalhos.get('Set-Cookie') ?? '', new RegExp(`^${COOKIE}=;.*Max-Age=0`));

  // Some: o usuário, as sessões, os votos, as sugestões, os envios e os códigos (pelo email_hmac)
  assert.equal(await contar('SELECT COUNT(*) AS n FROM usuarios WHERE id = ?', APAGA), 0);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM sessoes WHERE usuario_id = ?', APAGA), 0);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM votos WHERE usuario_id = ?', APAGA), 0);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM sugestoes WHERE usuario_id = ?', APAGA), 0);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM envios_sugestao WHERE usuario_id = ?', APAGA), 0);
  assert.equal(await contar("SELECT COUNT(*) AS n FROM codigos WHERE email_hmac = 'hmac-apaga'"), 0);

  // A outra pessoa não perde nada
  assert.equal(await contar('SELECT COUNT(*) AS n FROM usuarios WHERE id = ?', FICA), 1);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM sessoes WHERE usuario_id = ?', FICA), 1);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM votos WHERE usuario_id = ?', FICA), 2);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM envios_sugestao WHERE usuario_id = ?', FICA), 1);
  assert.equal(await contar("SELECT COUNT(*) AS n FROM codigos WHERE email_hmac = 'hmac-fica'"), 1);

  // O placar muda na hora (o cache foi limpo)
  assert.equal(await votosDoPlacar(REPO_VOTADO), 1);
  assert.equal(await votosDoPlacar('liketrek/TREK'), 0);

  // Log sem e-mail (hmac) nem id
  const log = logs.find((l) => l.includes('DELETE /api/eu'));
  assert.equal(log, 'DELETE /api/eu: conta apagada');
});

test('o candidato que veio de sugestão aprovada continua na rodada, com os votos de quem ficou', async () => {
  assert.equal(await contar('SELECT COUNT(*) AS n FROM repositorios WHERE rodada_id = 1 AND repo = ?', REPO_SUGERIDO), 1);
  assert.equal(await votosDoPlacar(REPO_SUGERIDO), 1);
});

test('depois de apagar, a sessão antiga não vale mais', async () => {
  assert.deepEqual((await pedir('/api/eu', { token: tokenApaga })).corpo, { conectado: false });
  assert.equal((await pedir('/api/eu', { metodo: 'DELETE', token: tokenApaga })).status, 401);
});
