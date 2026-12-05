// Funções de criptografia do login, só com a Web Crypto do Workers (sem dependências).

const codificador = new TextEncoder();

function paraHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Mesmo e-mail escrito de jeitos diferentes ("  Fulano@X.com ") vira o mesmo texto. É o endereço para
// onde o código vai; a chave da conta sai de chaveDaConta, abaixo.
export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Provedores em que "nome+qualquercoisa@" cai na mesma caixa de "nome@". Só estes: num domínio qualquer,
// a+b@empresa.com pode ser outra pessoa, e juntar os dois daria a a@ acesso à conta de a+b@.
const COM_ALIAS_MAIS = new Set([
  'gmail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'proton.me',
  'protonmail.com',
  'pm.me',
  'fastmail.com',
]);

// Chave da conta (o que vai para o HMAC): a mesma caixa de e-mail vira uma conta só, para um voto por
// pessoa não virar um voto por alias. Recebe o e-mail já normalizado (normalizarEmail).
// - googlemail.com é o gmail.com, e no Gmail os pontos do nome não contam (f.ulano = fulano);
// - nos provedores de COM_ALIAS_MAIS, tudo do primeiro "+" em diante sai (fulano+1 = fulano).
// Domínio próprio com "pega-tudo" continua dando contas diferentes: isso não dá para descobrir daqui.
export function chaveDaConta(email: string): string {
  const arroba = email.lastIndexOf('@');
  if (arroba < 1) return email;
  let nome = email.slice(0, arroba);
  let dominio = email.slice(arroba + 1);
  if (dominio === 'googlemail.com') dominio = 'gmail.com';
  if (COM_ALIAS_MAIS.has(dominio)) {
    const mais = nome.indexOf('+');
    if (mais > 0) nome = nome.slice(0, mais);
  }
  if (dominio === 'gmail.com') nome = nome.replaceAll('.', '');
  return nome ? `${nome}@${dominio}` : email;
}

// HMAC-SHA256 em hex
export async function hmac(segredo: string, texto: string): Promise<string> {
  const chave = await crypto.subtle.importKey(
    'raw',
    codificador.encode(segredo),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return paraHex(await crypto.subtle.sign('HMAC', chave, codificador.encode(texto)));
}

// SHA-256 em hex
export async function sha256(texto: string): Promise<string> {
  return paraHex(await crypto.subtle.digest('SHA-256', codificador.encode(texto)));
}

// Código de 6 dígitos sem viés de módulo: 2^32 não é múltiplo de 1.000.000, então os valores
// acima do maior múltiplo (4.294.000.000) são descartados e sorteados de novo.
const LIMITE_SEM_VIES = Math.floor(2 ** 32 / 1_000_000) * 1_000_000;

export function gerarCodigo(): string {
  const sorteio = new Uint32Array(1);
  do {
    crypto.getRandomValues(sorteio);
  } while (sorteio[0] >= LIMITE_SEM_VIES);
  return String(sorteio[0] % 1_000_000).padStart(6, '0');
}

// Token de sessão: 32 bytes aleatórios em base64url (sem padding)
export function gerarToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
