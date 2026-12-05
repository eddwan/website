// Gera src/data/emails-descartaveis.json a partir da lista aberta disposable-email-domains (CC0 1.0).
// O Worker usa o arquivo para recusar e-mails descartáveis no /api/entrar (worker/descartaveis.ts).
// Uso: npm run atualizar-descartaveis
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const FONTE =
  'https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf';
const SAIDA = resolve(import.meta.dirname, '../src/data/emails-descartaveis.json');
// Domínio como o Worker compara: letras, números, hífen e pontos, com pelo menos um ponto
const FORMATO_DOMINIO = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

const resposta = await fetch(FONTE);
if (!resposta.ok) throw new Error(`Falha ao baixar a lista: HTTP ${resposta.status}`);
const texto = await resposta.text();

const dominios = new Set();
const ignoradas = [];
for (const bruta of texto.split('\n')) {
  const linha = bruta.trim().toLowerCase();
  if (!linha || linha.startsWith('#')) continue;
  if (FORMATO_DOMINIO.test(linha)) dominios.add(linha);
  else ignoradas.push(linha);
}
if (dominios.size < 1000) throw new Error(`Só ${dominios.size} domínios: a lista veio estranha, nada foi gravado`);

const ordenados = [...dominios].sort();
const dados = {
  fonte: FONTE,
  licenca: 'CC0 1.0',
  atualizado_em: new Date().toISOString().slice(0, 10),
  dominios: ordenados,
};
// Um domínio por linha: o diff de uma atualização mostra só o que entrou e saiu
writeFileSync(SAIDA, JSON.stringify(dados, null, 2) + '\n');

console.log(`${ordenados.length} domínios gravados em ${SAIDA}`);
if (ignoradas.length) console.warn(`${ignoradas.length} linha(s) fora do formato ignorada(s): ${ignoradas.slice(0, 5).join(', ')}`);
