// Envio do código de login por e-mail.
// EMAIL_MODO=console (só local): escreve o código no log do wrangler dev, sem mandar nada.
// Qualquer outro valor: manda pela API do Resend (https://resend.com/docs/api-reference/emails/send-email),
// com fetch, sem SDK. Chave em env.RESEND_API_KEY (no ar: npx wrangler secret put RESEND_API_KEY).
// Reserva: se o Resend responder 429 por cota esgotada (do dia ou do mês), o mesmo e-mail vai pela
// Brevo (https://developers.brevo.com/reference/sendtransacemail), também sem SDK. Chave em
// env.BREVO_API_KEY (no ar: npx wrangler secret put BREVO_API_KEY). Outro erro do Resend continua erro.
// Privacidade: o e-mail de quem pede nunca vai para o log. Para cruzar com o banco, o log usa só
// o começo do email_hmac (refLog).

const RESEND = 'https://api.resend.com/emails';
const BREVO = 'https://api.brevo.com/v3/smtp/email';
const REMETENTE = { nome: 'eddwan.com', email: 'login@eddwan.com' };
const TIMEOUT = 10_000; // ms, para cada serviço
// name do 429 do Resend quando a cota acabou (o 429 de rate_limit_exceeded não troca de serviço)
const COTA_ESGOTADA = new Set(['daily_quota_exceeded', 'monthly_quota_exceeded']);

// O fetch dos dois serviços: os testes passam um falso; no Worker vai o fetch de verdade
export type Enviar = (url: string, init: RequestInit) => Promise<Response>;

interface Mensagem {
  email: string;
  assunto: string;
  texto: string;
  html: string;
}

// Falha de um serviço, com o motivo já sem o endereço. cotaEsgotada e cota: só o Resend usa.
type Resultado = { ok: true; cota?: CotaResend } | { ok: false; motivo: string; cotaEsgotada?: boolean };

// Cota já usada, lida dos cabeçalhos x-resend-daily-quota (só vem no plano grátis) e
// x-resend-monthly-quota da resposta do envio. null: o cabeçalho não veio (ou veio ilegível).
export interface CotaResend {
  dia: number | null;
  mes: number | null;
}

// Por onde o código saiu: o /api/entrar grava o uso na tabela meta (worker/uso.ts)
export type Envio = { servico: 'console' } | { servico: 'resend'; cota: CotaResend } | { servico: 'brevo' };

function texto(codigo: string): string {
  return [
    `Seu código para entrar: ${codigo}`,
    '',
    'Ele vale por 10 minutos.',
    '',
    'Se não foi você, é só ignorar este e-mail.',
  ].join('\n');
}

// Sem links de propósito: quem recebe só copia o código. O código só tem dígitos (vem de gerarCodigo),
// então entra no HTML sem escapar.
function html(codigo: string): string {
  return `<!doctype html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111;background:#fff">
  <p style="margin:0 0 16px;font-size:16px">Seu código para entrar:</p>
  <p style="margin:0 0 16px;font-size:36px;font-weight:700;letter-spacing:8px;font-family:ui-monospace,Menlo,Consolas,monospace">${codigo}</p>
  <p style="margin:0 0 16px;font-size:16px">Ele vale por 10 minutos.</p>
  <p style="margin:0;font-size:14px;color:#555">Se não foi você, é só ignorar este e-mail.</p>
</body>
</html>`;
}

// EMAIL_MODO não está no Env: só existe no .dev.vars (fora da lista de segredos do wrangler.jsonc, que
// gera os tipos); no ar vem undefined e o envio vai pelo Resend (ou pela Brevo, se a cota acabou).
// enviar só é passado nos testes.
export async function enviarCodigo(
  email: string,
  codigo: string,
  refLog: string,
  env: Env & { EMAIL_MODO?: string },
  enviar: Enviar = fetch,
): Promise<Envio> {
  if (env.EMAIL_MODO === 'console') {
    console.log(`[EMAIL_MODO=console] Código ${codigo} (email_hmac ${refLog}…)`);
    return { servico: 'console' };
  }

  const mensagem: Mensagem = {
    email,
    assunto: `Seu código para entrar no eddwan.com: ${codigo}`,
    texto: texto(codigo),
    html: html(codigo),
  };

  const resend = await pedirResend(mensagem, env.RESEND_API_KEY, enviar);
  if (resend.ok) {
    console.log(`/api/entrar: código enviado (resend) (email_hmac ${refLog}…)`);
    return { servico: 'resend', cota: resend.cota ?? { dia: null, mes: null } };
  }
  if (!resend.cotaEsgotada) throw new Error(resend.motivo);

  const brevo = await pedirBrevo(mensagem, env.BREVO_API_KEY, enviar);
  if (brevo.ok) {
    console.log(`/api/entrar: código enviado (brevo, cota do Resend acabou) (email_hmac ${refLog}…)`);
    return { servico: 'brevo' };
  }
  throw new Error(`${resend.motivo}; ${brevo.motivo}`);
}

async function pedirResend(m: Mensagem, chave: string | undefined, enviar: Enviar): Promise<Resultado> {
  if (!chave) return { ok: false, motivo: 'Resend: RESEND_API_KEY não configurada' };
  const resposta = await postar('Resend', enviar, RESEND, { Authorization: `Bearer ${chave}` }, {
    from: `${REMETENTE.nome} <${REMETENTE.email}>`,
    to: [m.email],
    subject: m.assunto,
    text: m.texto,
    html: m.html,
  });
  if ('motivo' in resposta) return { ok: false, motivo: resposta.motivo };
  if (resposta.ok) {
    return {
      ok: true,
      cota: { dia: lerCota(resposta, 'x-resend-daily-quota'), mes: lerCota(resposta, 'x-resend-monthly-quota') },
    };
  }
  // Erro do Resend: { name, message }
  const dados = await lerErro(resposta);
  const name = typeof dados?.name === 'string' ? dados.name : '';
  return {
    ok: false,
    motivo: `Resend respondeu HTTP ${resposta.status} (${descrever(name, dados?.message, m.email)})`,
    cotaEsgotada: resposta.status === 429 && COTA_ESGOTADA.has(name),
  };
}

async function pedirBrevo(m: Mensagem, chave: string | undefined, enviar: Enviar): Promise<Resultado> {
  if (!chave) return { ok: false, motivo: 'Brevo: BREVO_API_KEY não configurada' };
  const resposta = await postar('Brevo', enviar, BREVO, { 'api-key': chave, Accept: 'application/json' }, {
    sender: { name: REMETENTE.nome, email: REMETENTE.email },
    to: [{ email: m.email }],
    subject: m.assunto,
    textContent: m.texto,
    htmlContent: m.html,
  });
  if ('motivo' in resposta) return { ok: false, motivo: resposta.motivo };
  if (resposta.ok) return { ok: true };
  // Erro da Brevo: { code, message }
  const dados = await lerErro(resposta);
  const code = typeof dados?.code === 'string' ? dados.code : '';
  return { ok: false, motivo: `Brevo respondeu HTTP ${resposta.status} (${descrever(code, dados?.message, m.email)})` };
}

// POST em JSON com timeout. Erro de rede ou timeout vira motivo (a mensagem do fetch não traz o corpo).
async function postar(
  servico: string,
  enviar: Enviar,
  url: string,
  cabecalhos: Record<string, string>,
  corpo: unknown,
): Promise<Response | { motivo: string }> {
  try {
    return await enviar(url, {
      method: 'POST',
      headers: { ...cabecalhos, 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch (erro) {
    return { motivo: `${servico}: falha de rede (${erro instanceof Error ? erro.name : 'desconhecida'})` };
  }
}

// Cabeçalho de cota do Resend: inteiro não negativo, ou null
function lerCota(resposta: Response, nome: string): number | null {
  const valor = resposta.headers.get(nome)?.trim();
  return valor && /^\d{1,9}$/.test(valor) ? Number(valor) : null;
}

async function lerErro(resposta: Response): Promise<Record<string, unknown> | null> {
  try {
    const dados: unknown = await resposta.json();
    return dados && typeof dados === 'object' ? (dados as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// A mensagem dos serviços pode repetir o endereço (ex.: erro de validação do destinatário): sai do log
function descrever(nome: string, mensagem: unknown, email: string): string {
  if (!nome && typeof mensagem !== 'string') return 'corpo ilegível';
  return `${nome}: ${(typeof mensagem === 'string' ? mensagem : '').split(email).join('[e-mail]')}`;
}
