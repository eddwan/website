// Testes do uso dos planos grátis (worker/uso.ts) e do GET /api/admin/uso, com um D1 local descartável
// (como o admin.test.ts) e o token do Access assinado por um par RSA gerado na hora. Rodar: npm test

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, mock, test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import worker from './index.ts';
import { assinar, AUD, corpoValido, EQUIPE, novoPar, URL_CERTS, type Par } from './teste-jwt.ts';
import { lerUso, registrarUso } from './uso.ts';

const BASE = 'https://eddwan.com';
const DIA = 86_400;
// 10/12/2026 12:00 UTC e alguns vizinhos
const HOJE = Date.UTC(2026, 11, 10, 12) / 1000;
const MAIS_TARDE = HOJE + 3 * 3600;
const AMANHA = HOJE + DIA;
const MES_QUE_VEM = Date.UTC(2027, 0, 2, 12) / 1000;

let pasta: string;
let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
let par: Par;
let token: string;
let avisos: string[] = [];

async function pedirUso(jwt: string | null = token) {
  const headers = new Headers();
  if (jwt) headers.set('Cf-Access-Jwt-Assertion', jwt);
  const resposta = await worker.fetch!(new Request(`${BASE}/api/admin/uso`, { headers }) as never, env, proxy.ctx as never);
  return { status: resposta.status, corpo: (await resposta.json()) as Record<string, any> };
}

async function meta(chave: string): Promise<string | undefined> {
  return (await env.DB.prepare('SELECT valor FROM meta WHERE chave = ?').bind(chave).first<{ valor: string }>())?.valor;
}

before(async () => {
  pasta = mkdtempSync(join(tmpdir(), 'eddwan-uso-'));
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'eddwan-votos', '--local', '--persist-to', pasta], {
    stdio: 'ignore',
  });
  proxy = await getPlatformProxy<Env>({ persist: { path: join(pasta, 'v3') } });
  (globalThis as any).caches ??= proxy.caches;
  env = { ...proxy.env, ACCESS_AUD: AUD, ACCESS_EQUIPE: EQUIPE };

  par = await novoPar('chave-uso');
  token = await assinar(par, corpoValido('admin@exemplo.com'));
  const fetchOriginal = globalThis.fetch;
  mock.method(globalThis, 'fetch', async (entrada: RequestInfo | URL, init?: RequestInit) => {
    if (String(entrada) === URL_CERTS) return Response.json({ keys: [par.publica] });
    return fetchOriginal(entrada, init);
  });
  mock.method(console, 'log', () => {});
  mock.method(console, 'warn', (...args: unknown[]) => avisos.push(args.map(String).join(' ')));

  // Duas contas, votos na rodada aberta (a 1, da migração 0004) e uma sugestão pendente
  const agora = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO usuarios (id, email_hmac, criado_em) VALUES (1, 'h1', ?1), (2, 'h2', ?1)").bind(agora),
    env.DB.prepare(
      "INSERT INTO votos (rodada_id, repo, usuario_id, criado_em) VALUES (1, 'liketrek/TREK', 1, ?1), (1, 'liketrek/TREK', 2, ?1), (1, 'we-promise/sure', 1, ?1)",
    ).bind(agora),
    env.DB.prepare(
      `INSERT INTO sugestoes (repo, nome, usuario_id, motivo, licenca, estrelas, ultimo_commit, criado_em)
       VALUES ('dono/repo', 'Dono/Repo', 1, 'motivo', 'MIT', 1, ?1, ?1)`,
    ).bind(agora),
  ]);
});

beforeEach(async () => {
  avisos = [];
  await env.DB.prepare("DELETE FROM meta WHERE chave LIKE 'uso%' OR chave = 'alerta_uso_em'").run();
});

after(async () => {
  mock.restoreAll();
  await proxy?.dispose();
  if (pasta) rmSync(pasta, { recursive: true, force: true });
});

test('GET /api/admin/uso sem token do Access: 403', async () => {
  assert.equal((await pedirUso(null)).status, 403);
});

test('GET /api/admin/uso sem nada gravado: zeros, limites e os totais do banco', async () => {
  const { status, corpo } = await pedirUso();
  assert.equal(status, 200);
  assert.deepEqual(corpo, {
    resend: { dia: 0, mes: 0, limite_dia: 100, limite_mes: 3000, atualizado_em: null },
    brevo: { dia: 0, limite_dia: 300 },
    contas: 2,
    rodada: { id: 1, titulo: 'Rodada de teste (lives)', votos: 3 },
    sugestoes_pendentes: 1,
  });
});

test('GET /api/admin/uso mostra o que o último envio gravou', async () => {
  const agora = Math.floor(Date.now() / 1000);
  await registrarUso(env.DB, { servico: 'resend', cota: { dia: 42, mes: 1234 } }, agora);
  await registrarUso(env.DB, { servico: 'brevo' }, agora);
  const { corpo } = await pedirUso();
  assert.equal(corpo.resend.dia, 42);
  assert.equal(corpo.resend.mes, 1234);
  assert.equal(corpo.resend.atualizado_em, new Date(agora * 1000).toISOString());
  assert.equal(corpo.brevo.dia, 1);
});

test('Resend: grava só os cabeçalhos que vieram', async () => {
  await registrarUso(env.DB, { servico: 'resend', cota: { dia: 10, mes: 500 } }, HOJE);
  await registrarUso(env.DB, { servico: 'resend', cota: { dia: null, mes: 501 } }, MAIS_TARDE);
  assert.equal(await meta('uso_resend_dia'), '10');
  assert.equal(await meta('uso_resend_mes'), '501');
  assert.equal(await meta('uso_em'), String(MAIS_TARDE));
  // Sem nenhum cabeçalho: nada muda
  await registrarUso(env.DB, { servico: 'resend', cota: { dia: null, mes: null } }, MAIS_TARDE + 60);
  assert.equal(await meta('uso_em'), String(MAIS_TARDE));
});

test('números de outro dia ou mês contam como 0', async () => {
  await registrarUso(env.DB, { servico: 'resend', cota: { dia: 70, mes: 2000 } }, HOJE);
  assert.deepEqual([(await lerUso(env.DB, MAIS_TARDE)).resend.dia, (await lerUso(env.DB, MAIS_TARDE)).resend.mes], [70, 2000]);
  const amanha = await lerUso(env.DB, AMANHA);
  assert.deepEqual([amanha.resend.dia, amanha.resend.mes], [0, 2000]);
  const mesQueVem = await lerUso(env.DB, MES_QUE_VEM);
  assert.deepEqual([mesQueVem.resend.dia, mesQueVem.resend.mes], [0, 0]);
});

test('Brevo: soma 1 por envio e zera quando o dia UTC muda', async () => {
  await registrarUso(env.DB, { servico: 'brevo' }, HOJE);
  await registrarUso(env.DB, { servico: 'brevo' }, MAIS_TARDE);
  assert.equal(await meta('uso_brevo_dia'), '2');
  assert.equal((await lerUso(env.DB, MAIS_TARDE)).brevo.dia, 2);
  assert.equal((await lerUso(env.DB, AMANHA)).brevo.dia, 0);
  await registrarUso(env.DB, { servico: 'brevo' }, AMANHA);
  assert.equal(await meta('uso_brevo_dia'), '1');
});

test('alerta: abaixo de 80% não avisa', async () => {
  await registrarUso(env.DB, { servico: 'resend', cota: { dia: 79, mes: 2399 } }, HOJE);
  assert.deepEqual(avisos, []);
});

test('alerta: passou de 80% do dia, avisa uma vez por dia e sem e-mail', async () => {
  await registrarUso(env.DB, { servico: 'resend', cota: { dia: 80, mes: 100 } }, HOJE);
  await registrarUso(env.DB, { servico: 'resend', cota: { dia: 85, mes: 2500 } }, MAIS_TARDE);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /^Alerta de uso: uso do Resend acima de 80% \(dia 80\/100\)$/);
  assert.ok(!avisos[0].includes('@'));
  // No dia seguinte, avisa de novo (agora pelo mês)
  await registrarUso(env.DB, { servico: 'resend', cota: { dia: 1, mes: 2600 } }, AMANHA);
  assert.equal(avisos.length, 2);
  assert.match(avisos[1], /mês 2600\/3000/);
});

test('alerta: envio pela Brevo também avisa, uma vez por dia', async () => {
  await registrarUso(env.DB, { servico: 'brevo' }, HOJE);
  await registrarUso(env.DB, { servico: 'brevo' }, MAIS_TARDE);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /Brevo/);
});

test('EMAIL_MODO=console não grava nada', async () => {
  await registrarUso(env.DB, { servico: 'console' }, HOJE);
  assert.equal(await meta('uso_em'), undefined);
  assert.equal(await meta('uso_brevo_dia'), undefined);
});
