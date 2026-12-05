// Uso dos planos grátis de envio de e-mail, guardado na tabela meta (sem migração nova):
//   uso_resend_dia, uso_resend_mes: cota já usada, lida dos cabeçalhos do último envio pelo Resend
//   uso_em: quando o Resend respondeu esses números (segundos Unix)
//   uso_brevo_dia, uso_brevo_em: envios pela Brevo no dia UTC de uso_brevo_em (zera quando o dia muda)
//   alerta_uso_em: dia UTC (AAAA-MM-DD) do último aviso de uso alto no log, para avisar uma vez por dia
// O /api/entrar grava com ctx.waitUntil (registrarUso), sem atrasar a resposta; o GET /api/admin/uso lê (lerUso).
// Nada aqui leva e-mail nem id de ninguém.

import type { Envio } from './email.ts';

export const LIMITE_RESEND_DIA = 100; // plano grátis do Resend
export const LIMITE_RESEND_MES = 3000;
export const LIMITE_BREVO_DIA = 300; // plano grátis da Brevo
const ALERTA = 0.8; // avisa no log a partir de 80% do dia ou do mês

const diaUtc = (segundos: number) => new Date(segundos * 1000).toISOString().slice(0, 10); // AAAA-MM-DD
const mesUtc = (segundos: number) => diaUtc(segundos).slice(0, 7); // AAAA-MM

const upsert = (db: D1Database, chave: string, valor: string | number) =>
  db
    .prepare('INSERT INTO meta (chave, valor) VALUES (?1, ?2) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor')
    .bind(chave, String(valor));

// Grava o uso depois de um envio. agora em segundos Unix. Erro no banco vai para o log, sem subir:
// roda no waitUntil, depois que a pessoa já recebeu a resposta.
export async function registrarUso(db: D1Database, envio: Envio, agora: number): Promise<void> {
  try {
    if (envio.servico === 'resend') {
      const { dia, mes } = envio.cota;
      if (dia === null && mes === null) return; // sem cabeçalhos: nada a gravar
      const comandos = [upsert(db, 'uso_em', agora)];
      if (dia !== null) comandos.push(upsert(db, 'uso_resend_dia', dia));
      if (mes !== null) comandos.push(upsert(db, 'uso_resend_mes', mes));
      await db.batch(comandos);
      const passou: string[] = [];
      if (dia !== null && dia >= LIMITE_RESEND_DIA * ALERTA) passou.push(`dia ${dia}/${LIMITE_RESEND_DIA}`);
      if (mes !== null && mes >= LIMITE_RESEND_MES * ALERTA) passou.push(`mês ${mes}/${LIMITE_RESEND_MES}`);
      if (passou.length) await alertarUmaVezPorDia(db, agora, `uso do Resend acima de 80% (${passou.join(', ')})`);
    } else if (envio.servico === 'brevo') {
      // Soma 1 no mesmo dia UTC; noutro dia, recomeça em 1. O batch é uma transação: dois envios juntos não se perdem.
      await db.batch([
        db
          .prepare(
            `INSERT INTO meta (chave, valor) VALUES ('uso_brevo_dia', '1') ON CONFLICT(chave) DO UPDATE SET valor = CASE
               WHEN (SELECT valor FROM meta WHERE chave = 'uso_brevo_em') = ?1 THEN CAST(valor AS INTEGER) + 1 ELSE 1 END`,
          )
          .bind(diaUtc(agora)),
        upsert(db, 'uso_brevo_em', diaUtc(agora)),
      ]);
      // Se a Brevo está mandando, a cota do Resend acabou: também merece o aviso do dia
      await alertarUmaVezPorDia(db, agora, 'cota do Resend esgotada, códigos saindo pela Brevo');
    }
  } catch (erro) {
    console.error('Uso dos envios: falha ao gravar na meta', erro);
  }
}

// console.warn só no primeiro aviso do dia UTC: o UPDATE só muda a linha se a data gravada for outra
// (changes = 0 quando já avisou hoje), então dois pedidos juntos não avisam duas vezes.
async function alertarUmaVezPorDia(db: D1Database, agora: number, texto: string): Promise<void> {
  const resultado = await db
    .prepare(
      `INSERT INTO meta (chave, valor) VALUES ('alerta_uso_em', ?1)
       ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor WHERE valor <> excluded.valor`,
    )
    .bind(diaUtc(agora))
    .run();
  if (resultado.meta.changes > 0) console.warn(`Alerta de uso: ${texto}`);
}

export interface Uso {
  resend: { dia: number; mes: number; limite_dia: number; limite_mes: number; atualizado_em: string | null };
  brevo: { dia: number; limite_dia: number };
  contas: number;
  rodada: { id: number; titulo: string; votos: number } | null;
  sugestoes_pendentes: number;
}

// Números do GET /api/admin/uso. O que ficou de outro dia (ou mês) UTC conta como 0: a cota já zerou.
export async function lerUso(db: D1Database, agora: number): Promise<Uso> {
  const [meta, contas, rodada, pendentes] = await db.batch([
    db.prepare("SELECT chave, valor FROM meta WHERE chave LIKE 'uso\\_%' ESCAPE '\\'"),
    db.prepare('SELECT COUNT(*) AS n FROM usuarios'),
    db.prepare(
      `SELECT r.id, r.titulo, (SELECT COUNT(*) FROM votos v WHERE v.rodada_id = r.id) AS votos
       FROM rodadas r WHERE r.aberta = 1 ORDER BY r.id DESC LIMIT 1`,
    ),
    db.prepare("SELECT COUNT(*) AS n FROM sugestoes WHERE status = 'pendente'"),
  ]);
  const valores = new Map((meta.results as { chave: string; valor: string }[]).map((l) => [l.chave, l.valor]));
  const numero = (chave: string) => {
    const n = Number(valores.get(chave));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };

  const usoEm = numero('uso_em') || null;
  const mesmoDia = usoEm !== null && diaUtc(usoEm) === diaUtc(agora);
  const mesmoMes = usoEm !== null && mesUtc(usoEm) === mesUtc(agora);
  const r = rodada.results[0] as { id: number; titulo: string; votos: number } | undefined;

  return {
    resend: {
      dia: mesmoDia ? numero('uso_resend_dia') : 0,
      mes: mesmoMes ? numero('uso_resend_mes') : 0,
      limite_dia: LIMITE_RESEND_DIA,
      limite_mes: LIMITE_RESEND_MES,
      atualizado_em: usoEm === null ? null : new Date(usoEm * 1000).toISOString(),
    },
    brevo: {
      dia: valores.get('uso_brevo_em') === diaUtc(agora) ? numero('uso_brevo_dia') : 0,
      limite_dia: LIMITE_BREVO_DIA,
    },
    contas: (contas.results[0] as { n: number }).n,
    rodada: r ? { id: r.id, titulo: r.titulo, votos: r.votos } : null,
    sugestoes_pendentes: (pendentes.results[0] as { n: number }).n,
  };
}
