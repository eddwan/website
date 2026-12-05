// Testes do enviarCodigo (worker/email.ts), com node:test e um fetch falso. Rodar: npm test
// Confere a troca para a Brevo só quando a cota do Resend acabou, os motivos de erro e que nem
// o erro nem o log levam o endereço.

import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { enviarCodigo, type Enviar } from './email.ts';

const EMAIL = 'fulano@exemplo.com';
const CODIGO = '123456';
const REF = 'abcdef123456';
const ENV = { RESEND_API_KEY: 're_teste', BREVO_API_KEY: 'xkeysib-teste' } as unknown as Env;
const RESEND = 'https://api.resend.com/emails';
const BREVO = 'https://api.brevo.com/v3/smtp/email';

interface Pedido {
  url: string;
  init: RequestInit;
  corpo: Record<string, unknown>;
}

let pedidos: Pedido[] = [];
let logs: string[] = [];

// Devolve, em ordem, uma resposta por chamada; registra cada pedido
function fetchFalso(...respostas: Response[]): Enviar {
  return async (url, init) => {
    pedidos.push({ url, init, corpo: JSON.parse(String(init.body)) });
    const resposta = respostas.shift();
    if (!resposta) throw new Error(`chamada inesperada a ${url}`);
    return resposta;
  };
}

const jsonResp = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  pedidos = [];
  logs = [];
  for (const nivel of ['log', 'warn', 'error'] as const) {
    mock.method(console, nivel, (...args: unknown[]) => logs.push(args.join(' ')));
  }
});
afterEach(() => mock.restoreAll());

test('Resend ok: envia só pelo Resend e o log diz o serviço', async () => {
  const envio = await enviarCodigo(EMAIL, CODIGO, REF, ENV, fetchFalso(jsonResp(200, { id: 'x' })));
  assert.deepEqual(envio, { servico: 'resend', cota: { dia: null, mes: null } });

  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].url, RESEND);
  assert.equal((pedidos[0].init.headers as Record<string, string>).Authorization, 'Bearer re_teste');
  assert.deepEqual(pedidos[0].corpo.to, [EMAIL]);
  assert.ok(pedidos[0].init.signal, 'sem timeout');
  assert.ok(logs.some((l) => l.includes('código enviado (resend)')));
  assert.ok(logs.every((l) => !l.includes(EMAIL)));
});

test('Resend 429 daily_quota_exceeded: o mesmo e-mail vai pela Brevo', async () => {
  const envio = await enviarCodigo(
    EMAIL,
    CODIGO,
    REF,
    ENV,
    fetchFalso(
      jsonResp(429, { statusCode: 429, name: 'daily_quota_exceeded', message: 'You have reached your daily email sending quota.' }),
      jsonResp(201, { messageId: '<x@brevo>' }),
    ),
  );

  assert.deepEqual(envio, { servico: 'brevo' });
  assert.equal(pedidos.length, 2);
  const [resend, brevo] = pedidos;
  assert.equal(brevo.url, BREVO);
  const cabecalhos = brevo.init.headers as Record<string, string>;
  assert.equal(cabecalhos['api-key'], 'xkeysib-teste');
  assert.equal(cabecalhos['Content-Type'], 'application/json');
  assert.ok(brevo.init.signal, 'sem timeout');
  assert.deepEqual(brevo.corpo.sender, { name: 'eddwan.com', email: 'login@eddwan.com' });
  assert.deepEqual(brevo.corpo.to, [{ email: EMAIL }]);
  // Mesmo conteúdo do que foi pedido ao Resend
  assert.equal(brevo.corpo.subject, resend.corpo.subject);
  assert.equal(brevo.corpo.textContent, resend.corpo.text);
  assert.equal(brevo.corpo.htmlContent, resend.corpo.html);
  assert.ok(String(brevo.corpo.textContent).includes(CODIGO));
  assert.ok(logs.some((l) => l.includes('código enviado (brevo, cota do Resend acabou)')));
  assert.ok(logs.every((l) => !l.includes(EMAIL)));
});

test('Resend ok devolve a cota usada dos cabeçalhos x-resend-daily-quota e x-resend-monthly-quota', async () => {
  const resposta = new Response('{"id":"x"}', {
    status: 200,
    headers: { 'x-resend-daily-quota': '42', 'x-resend-monthly-quota': '1234' },
  });
  assert.deepEqual(await enviarCodigo(EMAIL, CODIGO, REF, ENV, fetchFalso(resposta)), {
    servico: 'resend',
    cota: { dia: 42, mes: 1234 },
  });
  // Ilegível ou ausente vira null
  const estranha = new Response('{}', { status: 200, headers: { 'x-resend-daily-quota': 'abc' } });
  assert.deepEqual(await enviarCodigo(EMAIL, CODIGO, REF, ENV, fetchFalso(estranha)), {
    servico: 'resend',
    cota: { dia: null, mes: null },
  });
});

test('Resend 429 monthly_quota_exceeded também troca para a Brevo', async () => {
  await enviarCodigo(EMAIL, CODIGO, REF, ENV, fetchFalso(jsonResp(429, { name: 'monthly_quota_exceeded', message: 'x' }), jsonResp(201, {})));
  assert.deepEqual(
    pedidos.map((p) => p.url),
    [RESEND, BREVO],
  );
});

test('Resend 429 por excesso de pedidos (não é cota) não troca de serviço', async () => {
  await assert.rejects(
    enviarCodigo(EMAIL, CODIGO, REF, ENV, fetchFalso(jsonResp(429, { name: 'rate_limit_exceeded', message: 'Too many requests' }))),
    /Resend respondeu HTTP 429 \(rate_limit_exceeded/,
  );
  assert.equal(pedidos.length, 1);
});

test('Resend 422: erro sem chamar a Brevo, e sem o endereço', async () => {
  await assert.rejects(
    enviarCodigo(
      EMAIL,
      CODIGO,
      REF,
      ENV,
      fetchFalso(jsonResp(422, { name: 'validation_error', message: `Invalid \`to\` field: ${EMAIL}` })),
    ),
    (erro: Error) => {
      assert.match(erro.message, /^Resend respondeu HTTP 422 \(validation_error: Invalid `to` field: \[e-mail\]\)$/);
      assert.ok(!erro.message.includes(EMAIL));
      return true;
    },
  );
  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].url, RESEND);
});

test('os dois falham: o erro traz os dois motivos e não traz o endereço', async () => {
  await assert.rejects(
    enviarCodigo(
      EMAIL,
      CODIGO,
      REF,
      ENV,
      fetchFalso(
        jsonResp(429, { name: 'daily_quota_exceeded', message: `Quota exceeded for ${EMAIL}` }),
        jsonResp(400, { code: 'invalid_parameter', message: `email is not valid in to: ${EMAIL}` }),
      ),
    ),
    (erro: Error) => {
      assert.match(erro.message, /Resend respondeu HTTP 429 \(daily_quota_exceeded: /);
      assert.match(erro.message, /Brevo respondeu HTTP 400 \(invalid_parameter: email is not valid in to: \[e-mail\]\)/);
      assert.ok(!erro.message.includes(EMAIL));
      return true;
    },
  );
  assert.equal(pedidos.length, 2);
  assert.ok(logs.every((l) => !l.includes('código enviado')));
});

test('falha de rede na Brevo também entra no erro com os dois motivos', async () => {
  const enviar: Enviar = async (url, init) => {
    pedidos.push({ url, init, corpo: JSON.parse(String(init.body)) });
    if (url === RESEND) return jsonResp(429, { name: 'daily_quota_exceeded', message: 'x' });
    throw new DOMException('tempo esgotado', 'TimeoutError');
  };
  await assert.rejects(enviarCodigo(EMAIL, CODIGO, REF, ENV, enviar), /Resend respondeu HTTP 429.*; Brevo: falha de rede \(TimeoutError\)/);
});

test('EMAIL_MODO=console não manda nada', async () => {
  const enviar: Enviar = async () => assert.fail('não deveria chamar o fetch');
  await enviarCodigo(EMAIL, CODIGO, REF, { ...ENV, EMAIL_MODO: 'console' } as Env & { EMAIL_MODO: string }, enviar);
  assert.equal(pedidos.length, 0);
  assert.ok(logs.some((l) => l.includes(`Código ${CODIGO}`)));
});
