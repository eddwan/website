// Testes da gestão de rodadas (/api/admin/rodadas*, Live 9, issue #23) e do placar sem rodada aberta,
// passando pelo fetch do Worker de verdade, no mesmo esquema do admin.test.ts: D1 local descartável numa
// pasta temporária (migrações de migrations/ antes), token do Access assinado por um par RSA de teste.
// Os testes rodam em ordem e um continua do estado do outro (rodada 1 da migração 0004, aberta, com 12
// candidatos). Rodar: npm test

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, mock, test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import worker from './index.ts';
import { assinar, AUD, corpoValido, EQUIPE, novoPar, URL_CERTS, type Par } from './teste-jwt.ts';

const BASE = 'https://eddwan.com';
let pasta: string;
let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
let par: Par;
let token: string;

// Pedido ao Worker. token: string = cabeçalho do Access; null = sem cabeçalho.
async function pedir(caminho: string, opcoes: { metodo?: string; corpo?: unknown; token?: string | null } = {}) {
  const headers = new Headers();
  const jwt = opcoes.token === undefined ? token : opcoes.token;
  if (jwt !== null) headers.set('Cf-Access-Jwt-Assertion', jwt);
  if (opcoes.corpo !== undefined) headers.set('Content-Type', 'application/json');
  const request = new Request(`${BASE}${caminho}`, {
    method: opcoes.metodo ?? 'GET',
    headers,
    body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
  });
  const resposta = await worker.fetch!(request as never, env, proxy.ctx as never);
  return { status: resposta.status, corpo: (await resposta.json()) as Record<string, any> };
}

const contar = async (sql: string) => (await env.DB.prepare(sql).first<{ n: number }>())?.n;

before(async () => {
  pasta = mkdtempSync(join(tmpdir(), 'eddwan-rodadas-'));
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'eddwan-votos', '--local', '--persist-to', pasta], {
    stdio: 'ignore',
  });
  proxy = await getPlatformProxy<Env>({ persist: { path: join(pasta, 'v3') } });
  (globalThis as any).caches ??= proxy.caches;
  env = { ...proxy.env, ACCESS_AUD: AUD, ACCESS_EQUIPE: EQUIPE };

  par = await novoPar('chave-teste');
  token = await assinar(par, corpoValido('admin@exemplo.com'));
  const fetchOriginal = globalThis.fetch;
  mock.method(globalThis, 'fetch', async (entrada: RequestInfo | URL, init?: RequestInit) => {
    if (String(entrada) === URL_CERTS) return Response.json({ keys: [par.publica] });
    return fetchOriginal(entrada, init);
  });
  mock.method(console, 'log', () => {});
  mock.method(console, 'warn', () => {});

  // Duas pessoas (para os votos) e duas sugestões pendentes: uma nova e uma de um repo que já foi
  // candidato da rodada 1. A rodada 1 "foi criada" ontem: no ar ela é de dias antes de qualquer aprovação.
  // As cargas das Rodadas 2, 3 e 4 (migrações 0008, 0009 e 0010, só dados) saem: estes testes contam a partir de um banco só com a
  // rodada 1, e a rodada que eles criam volta a ter o id 2 (sem AUTOINCREMENT, o SQLite usa o maior id + 1).
  const agora = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM repositorios WHERE rodada_id IN (SELECT id FROM rodadas WHERE titulo IN ('Rodada 2: o próximo vídeo', 'Rodada 3: o próximo vídeo', 'Rodada 4: o próximo vídeo'))"),
    env.DB.prepare("DELETE FROM rodadas WHERE titulo IN ('Rodada 2: o próximo vídeo', 'Rodada 3: o próximo vídeo', 'Rodada 4: o próximo vídeo')"),
  ]);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO usuarios (id, email_hmac, criado_em) VALUES (901, 'hmac-a', ?), (902, 'hmac-b', ?)").bind(agora, agora),
    env.DB.prepare('UPDATE repositorios SET criado_em = criado_em - 86400 WHERE rodada_id = 1'),
    ...['Dono/Esperando', 'linkwarden/linkwarden'].map((nome) =>
      env.DB.prepare(
        `INSERT INTO sugestoes (repo, nome, usuario_id, motivo, licenca, estrelas, ultimo_commit, criado_em)
         VALUES (lower(?1), ?1, 901, 'motivo', 'MIT', 100, ?2, ?2)`,
      ).bind(nome, agora),
    ),
  ]);
});

after(async () => {
  mock.restoreAll();
  await proxy?.dispose();
  if (pasta) rmSync(pasta, { recursive: true, force: true });
});

test('GET /api/admin/rodadas lista as rodadas com totais', async () => {
  const { status, corpo } = await pedir('/api/admin/rodadas');
  assert.equal(status, 200);
  assert.deepEqual(corpo.rodadas, [
    { id: 1, titulo: 'Rodada de teste (lives)', aberta: true, fechada_em: null, candidatos: 12, votos: 0 },
  ]);
  assert.equal(corpo.aguardando, 0);
});

// Cada corpo inválido dá 400 e não grava nada (nem a rodada, nem metade dos candidatos).
test('POST /api/admin/rodadas recusa corpo inválido sem gravar nada', async () => {
  const bom = { repo: 'foo/bar', nome: 'bar', url: 'https://github.com/foo/bar', resumo: 'Resumo.' };
  const casos: [string, unknown][] = [
    ['título vazio', { titulo: '   ', candidatos: [bom] }],
    ['candidatos não é lista', { titulo: 'R', candidatos: 'foo/bar' }],
    ['repo sem dono', { titulo: 'R', candidatos: [{ ...bom, repo: 'bar' }] }],
    ['url de outro site', { titulo: 'R', candidatos: [{ ...bom, url: 'https://gitlab.com/foo/bar' }] }],
    ['url de outro repo', { titulo: 'R', candidatos: [{ ...bom, url: 'https://github.com/foo/outro' }] }],
    ['url sem https', { titulo: 'R', candidatos: [{ ...bom, url: 'http://github.com/foo/bar' }] }],
    ['url com query', { titulo: 'R', candidatos: [{ ...bom, url: 'https://github.com/foo/bar?tab=readme' }] }],
    ['resumo vazio', { titulo: 'R', candidatos: [{ ...bom, resumo: '' }] }],
    ['repetido (maiúsculas)', { titulo: 'R', candidatos: [bom, { ...bom, repo: 'Foo/Bar', url: 'https://github.com/Foo/Bar' }] }],
  ];
  for (const [caso, corpo] of casos) {
    const resposta = await pedir('/api/admin/rodadas', { metodo: 'POST', corpo });
    assert.equal(resposta.status, 400, caso);
  }
  assert.equal(await contar('SELECT COUNT(*) AS n FROM rodadas'), 1);
  assert.equal(await contar("SELECT COUNT(*) AS n FROM repositorios WHERE repo = 'foo/bar'"), 0);
});

test('POST /api/admin/rodadas cria a rodada fechada, com repo em minúsculas', async () => {
  const { status, corpo } = await pedir('/api/admin/rodadas', {
    metodo: 'POST',
    corpo: {
      titulo: '  Rodada 2  ',
      candidatos: [
        { repo: 'Foo/Bar', nome: 'Bar', url: 'https://github.com/Foo/Bar/', resumo: '  Um resumo.  ' },
        { repo: 'baz/qux', nome: 'qux', url: 'https://github.com/baz/qux', resumo: 'Outro resumo.' },
      ],
    },
  });
  assert.equal(status, 201);
  assert.deepEqual(corpo.rodada, { id: 2, titulo: 'Rodada 2', aberta: false, candidatos: 2 });
  const linha = await env.DB.prepare("SELECT repo, nome, url, resumo FROM repositorios WHERE rodada_id = 2 AND repo = 'foo/bar'").first();
  assert.deepEqual({ ...linha }, { repo: 'foo/bar', nome: 'Bar', url: 'https://github.com/Foo/Bar', resumo: 'Um resumo.' });
  const lista = await pedir('/api/admin/rodadas');
  assert.deepEqual(lista.corpo.rodadas[0], { id: 2, titulo: 'Rodada 2', aberta: false, fechada_em: null, candidatos: 2, votos: 0 });
});

test('abrir com outra rodada aberta dá 409 e não muda nada', async () => {
  const { status, corpo } = await pedir('/api/admin/rodadas/2/abrir', { metodo: 'POST' });
  assert.equal(status, 409);
  assert.match(corpo.erro, /rodada 1 está aberta/);
  assert.equal(await contar('SELECT COUNT(*) AS n FROM rodadas WHERE aberta = 1'), 1);
  assert.equal(await contar('SELECT aberta AS n FROM rodadas WHERE id = 2'), 0);
});

// Empate em 2 votos: os dois são vencedores. Fechar de novo devolve exatamente a mesma resposta.
test('fechar devolve o placar final e os vencedores (empate: todos), e é idempotente', async () => {
  await env.DB.prepare(
    `INSERT INTO votos (rodada_id, repo, usuario_id, criado_em) VALUES
       (1, 'we-promise/sure', 901, 1), (1, 'we-promise/sure', 902, 1),
       (1, 'DIYgod/pinky', 901, 1), (1, 'DIYgod/pinky', 902, 1),
       (1, 'liketrek/TREK', 901, 1)`,
  ).run();
  const primeira = await pedir('/api/admin/rodadas/1/fechar', { metodo: 'POST' });
  assert.equal(primeira.status, 200);
  assert.equal(primeira.corpo.rodada.aberta, false);
  assert.equal(typeof primeira.corpo.rodada.fechada_em, 'number');
  assert.equal(primeira.corpo.candidatos.length, 12);
  assert.deepEqual(primeira.corpo.vencedores, [
    { repo: 'DIYgod/pinky', nome: 'pinky', votos: 2 },
    { repo: 'we-promise/sure', nome: 'sure', votos: 2 },
  ]);
  assert.equal(primeira.corpo.candidatos[2].votos, 1);
  assert.equal(primeira.corpo.candidatos.at(-1).votos, 0); // os sem voto também vêm
  assert.ok(!JSON.stringify(primeira.corpo).includes('usuario'));

  const segunda = await pedir('/api/admin/rodadas/1/fechar', { metodo: 'POST' });
  assert.equal(segunda.status, 200);
  assert.deepEqual(segunda.corpo, primeira.corpo);
});

// Sem rodada aberta, o placar público traz a última encerrada; a rodada 2 (preparada, nunca aberta,
// id maior) não conta como encerrada.
test('GET /api/votacao sem rodada aberta mostra o placar final da última encerrada', async () => {
  const { status, corpo } = await pedir('/api/votacao', { token: null });
  assert.equal(status, 200);
  assert.equal(corpo.rodada, null);
  assert.deepEqual(corpo.candidatos, []);
  assert.equal(corpo.ultima.id, 1);
  assert.equal(corpo.ultima.candidatos.length, 12);
  assert.deepEqual(
    corpo.ultima.vencedores.map((v: { repo: string }) => v.repo),
    ['DIYgod/pinky', 'we-promise/sure'],
  );
});

// Aprovar sem rodada aberta: fica aguardando; ao abrir a rodada 2, entra como candidato com o resumo.
test('aprovada sem rodada aberta entra como candidata quando a próxima rodada abre', async () => {
  const aprovar = await pedir('/api/admin/sugestoes/Dono/Esperando/aprovar', { metodo: 'POST', corpo: { resumo: 'Esperou a vez.' } });
  assert.equal(aprovar.status, 200);
  assert.equal(aprovar.corpo.aguardando, true);
  assert.equal((await pedir('/api/admin/rodadas')).corpo.aguardando, 1);

  const abrir = await pedir('/api/admin/rodadas/2/abrir', { metodo: 'POST' });
  assert.equal(abrir.status, 200);
  assert.deepEqual(abrir.corpo, { ok: true, rodada: { id: 2, titulo: 'Rodada 2', aberta: true, candidatos: 3 }, entraram: 1 });
  const placar = await pedir('/api/votacao', { token: null });
  assert.equal(placar.corpo.rodada.id, 2);
  const candidato = placar.corpo.candidatos.find((c: { repo: string }) => c.repo === 'dono/esperando');
  assert.deepEqual(candidato, {
    repo: 'dono/esperando',
    nome: 'Esperando',
    url: 'https://github.com/Dono/Esperando',
    resumo: 'Esperou a vez.',
    votos: 0,
  });
  assert.equal((await pedir('/api/admin/rodadas')).corpo.aguardando, 0);
});

test('abrir a rodada que já está aberta dá 200 sem mudar nada; abrir outra dá 409', async () => {
  const deNovo = await pedir('/api/admin/rodadas/2/abrir', { metodo: 'POST' });
  assert.equal(deNovo.status, 200);
  assert.equal(deNovo.corpo.entraram, 0);
  assert.equal(deNovo.corpo.rodada.candidatos, 3);
  const outra = await pedir('/api/admin/rodadas/1/abrir', { metodo: 'POST' });
  assert.equal(outra.status, 409);
});

// Um repo que já foi candidato numa rodada antiga e é sugerido (e aprovado) de novo, sem rodada aberta,
// também entra na próxima: só conta como "já entrou" o candidato criado depois da aprovação.
test('sugestão de repo de rodada antiga, aprovada sem rodada aberta, entra na próxima', async () => {
  assert.equal((await pedir('/api/admin/rodadas/2/fechar', { metodo: 'POST' })).status, 200);
  const aprovar = await pedir('/api/admin/sugestoes/linkwarden/linkwarden/aprovar', { metodo: 'POST', corpo: { resumo: 'De volta.' } });
  assert.equal(aprovar.corpo.aguardando, true);
  const criar = await pedir('/api/admin/rodadas', { metodo: 'POST', corpo: { titulo: 'Rodada 3', candidatos: [] } });
  assert.equal(criar.status, 201);
  const abrir = await pedir(`/api/admin/rodadas/${criar.corpo.rodada.id}/abrir`, { metodo: 'POST' });
  assert.equal(abrir.status, 200);
  assert.equal(abrir.corpo.entraram, 1);
  const linha = await env.DB.prepare('SELECT repo, resumo FROM repositorios WHERE rodada_id = 3').first();
  assert.deepEqual({ ...linha }, { repo: 'linkwarden/linkwarden', resumo: 'De volta.' });
});

test('rodada inexistente dá 404; id fora do formato também', async () => {
  assert.equal((await pedir('/api/admin/rodadas/99/fechar', { metodo: 'POST' })).status, 404);
  assert.equal((await pedir('/api/admin/rodadas/99/abrir', { metodo: 'POST' })).status, 404);
  assert.equal((await pedir('/api/admin/rodadas/abc/fechar', { metodo: 'POST' })).status, 404);
});

test('método errado dá 405', async () => {
  assert.equal((await pedir('/api/admin/rodadas/1/fechar')).status, 405);
  assert.equal((await pedir('/api/admin/rodadas', { metodo: 'DELETE' })).status, 405);
});

test('sem token dá 403 em todas as rotas de rodadas', async () => {
  for (const [caminho, metodo] of [
    ['/api/admin/rodadas', 'GET'],
    ['/api/admin/rodadas', 'POST'],
    ['/api/admin/rodadas/3/abrir', 'POST'],
    ['/api/admin/rodadas/3/fechar', 'POST'],
  ]) {
    const { status, corpo } = await pedir(caminho, { metodo, token: null, corpo: metodo === 'POST' ? {} : undefined });
    assert.equal(status, 403, `${metodo} ${caminho}`);
    assert.equal(corpo.erro, 'Acesso negado');
  }
  assert.equal(await contar('SELECT aberta AS n FROM rodadas WHERE id = 3'), 1);
});
