-- Migration number: 0007 	 2026-12-01T23:50:00.000Z
-- Sétima migração: gestão de rodadas (Live 9, issue #23).
-- Datas em segundos Unix (INTEGER), como nas anteriores.

-- fechada_em: quando a rodada foi encerrada (POST /api/admin/rodadas/<id>/fechar). Rodada nova nasce
-- fechada (aberta = 0) e com fechada_em NULL: "preparada", ainda não abriu. Assim a /votacao mostra o
-- placar da última rodada encerrada, e não o de uma rodada que só está esperando a vez.
ALTER TABLE rodadas ADD COLUMN fechada_em INTEGER;

-- resumo: o texto do cartão, escrito ao aprovar. Sem rodada aberta, a sugestão fica aprovada e o
-- candidato só entra quando a próxima rodada abrir, com este resumo.
ALTER TABLE sugestoes ADD COLUMN resumo TEXT;

UPDATE meta SET valor = '6' WHERE chave = 'esquema';
