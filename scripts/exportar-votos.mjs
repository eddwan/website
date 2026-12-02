// Exporta o placar de todas as rodadas do D1 para JSON (roda na máquina do Eddwan, issue #23).
// Usa o wrangler, sem rota nova na API. Só contagens: nada de usuarios nem usuario_id.
// Uso: npm run exportar-votos -- [--remote] [--saida caminho.json]
// Padrão: banco local (--local) e votos-exportados.json na raiz do projeto.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const BANCO = 'eddwan-votos';
const SAIDA_PADRAO = resolve(import.meta.dirname, '../votos-exportados.json');

// Uma linha por candidato. LEFT JOIN nos dois lados: candidato sem voto sai com 0 e rodada
// sem candidatos sai com repo nulo. COUNT(v.repo) conta só os votos que existem.
// repositorios.repo guarda a grafia do GitHub; a saída vai em minúsculas, como no resto do banco.
const SQL = `
SELECT r.id AS rodada_id, r.titulo, r.aberta,
       lower(c.repo) AS repo, c.nome, c.url,
       COUNT(v.repo) AS votos
FROM rodadas r
LEFT JOIN repositorios c ON c.rodada_id = r.id
LEFT JOIN votos v ON v.rodada_id = c.rodada_id AND v.repo = c.repo
GROUP BY r.id, c.repo
ORDER BY r.id, votos DESC, lower(c.repo)
`
  .trim()
  .replace(/\s+/g, ' ');

// --- Argumentos ---

const args = process.argv.slice(2);
let remoto = false;
let saida = SAIDA_PADRAO;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--remote') remoto = true;
  else if (a === '--local') remoto = false;
  else if (a === '--saida' && args[i + 1]) saida = resolve(args[++i]);
  else if (a.startsWith('--saida=')) saida = resolve(a.slice('--saida='.length));
  else {
    console.error(`Argumento desconhecido: ${a}\nUso: npm run exportar-votos -- [--remote] [--saida caminho.json]`);
    process.exit(1);
  }
}

// --- Consulta no D1 ---

const execucao = spawnSync(
  'npx',
  ['wrangler', 'd1', 'execute', BANCO, remoto ? '--remote' : '--local', '--json', '--command', SQL],
  { encoding: 'utf8', cwd: resolve(import.meta.dirname, '..') },
);
if (execucao.error || execucao.status !== 0) {
  console.error(`O wrangler falhou (${remoto ? 'remoto' : 'local'}):`);
  console.error(execucao.error?.message ?? (execucao.stderr || execucao.stdout).trim());
  process.exit(1);
}

let linhas;
try {
  const [resposta] = JSON.parse(execucao.stdout);
  if (!resposta?.success) throw new Error(JSON.stringify(resposta?.error ?? resposta));
  linhas = resposta.results;
} catch (erro) {
  console.error(`Resposta inesperada do wrangler: ${erro.message}`);
  if (execucao.stderr.trim()) console.error(execucao.stderr.trim());
  process.exit(1);
}

// --- Agrupa por rodada (as linhas já vêm em ordem de rodada, votos e repo) ---

const rodadas = new Map();
for (const l of linhas) {
  if (!rodadas.has(l.rodada_id)) {
    rodadas.set(l.rodada_id, { id: l.rodada_id, titulo: l.titulo, aberta: l.aberta === 1, candidatos: [] });
  }
  if (l.repo != null) {
    rodadas.get(l.rodada_id).candidatos.push({ repo: l.repo, nome: l.nome, url: l.url, votos: l.votos });
  }
}

const exportacao = {
  exportado_em: new Date().toISOString(),
  origem: remoto ? 'remoto' : 'local',
  rodadas: [...rodadas.values()],
};
writeFileSync(saida, JSON.stringify(exportacao, null, 2) + '\n');

const plural = (n, palavra) => `${n} ${palavra}${n === 1 ? '' : 's'}`;
for (const r of exportacao.rodadas) {
  const total = r.candidatos.reduce((soma, c) => soma + c.votos, 0);
  console.log(
    `Rodada ${r.id} (${r.aberta ? 'aberta' : 'fechada'}): ${plural(r.candidatos.length, 'candidato')}, ${plural(total, 'voto')}`,
  );
}
