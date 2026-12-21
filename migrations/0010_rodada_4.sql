-- Migration number: 0010 	 2026-12-21T18:00:00.000Z
-- Décima migração: carga da Rodada 4, preparada: nasce fechada (aberta = 0, fechada_em NULL) e abre pelo
-- /admin (POST /api/admin/rodadas/<id>/abrir); as sugestões aprovadas que esperam a próxima rodada entram
-- nessa hora. A Rodada 3 fechou em 21/12/2026 com 5 empatados em 1 voto; o Eddwan escolheu o
-- claude-animation-skills como vencedor.
-- Candidatos: 14 do Ranking v2 de 21/12/2026 que nunca saíram em vídeo (conferido até o Vol. 41 e o X06)
-- e nunca foram candidatos de nenhuma rodada (1, 2 e 3). Sem alertas de risco, commit em até 30 dias,
-- no máximo 2 por categoria.
-- O id da rodada não é fixo: os candidatos usam (SELECT MAX(id) FROM rodadas), a rodada recém-criada.
-- repo em minúsculas (dono/nome); nome e url na grafia do GitHub. Datas em segundos Unix, como nas anteriores.

INSERT INTO rodadas (titulo, aberta, fechada_em, criado_em) VALUES ('Rodada 4: o próximo vídeo', 0, NULL, unixepoch());

INSERT INTO repositorios (rodada_id, repo, nome, url, resumo, criado_em) VALUES
  ((SELECT MAX(id) FROM rodadas), 'mksglu/context-mode', 'context-mode', 'https://github.com/mksglu/context-mode', 'Plugin que tira a saída das ferramentas do contexto do agente de código e guarda para busca: 99% menos bytes no contexto.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'juliusbrussee/caveman', 'caveman', 'https://github.com/JuliusBrussee/caveman', '"Por que muita palavra se pouca resolve": skill e proxy que fazem o agente de código responder curto e gastar menos tokens.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'mudler/localai', 'LocalAI', 'https://github.com/mudler/LocalAI', 'Roda LLMs, visão, voz, imagem e vídeo em qualquer hardware, com API compatível com a da OpenAI.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'cherryhq/cherry-studio', 'cherry-studio', 'https://github.com/CherryHQ/cherry-studio', 'App de IA no desktop com vários modelos, agentes, base de conhecimento e ferramentas num lugar só.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'can1357/oh-my-pi', 'oh-my-pi', 'https://github.com/can1357/oh-my-pi', 'Agente de código no terminal com IDE embutida (LSP e depurador), fork turbinado do Pi.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), '1jehuang/jcode', 'jcode', 'https://github.com/1jehuang/jcode', 'Agente de código em Rust feito para fluxos pesados, com vários agentes trabalhando em paralelo.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'javis603/token-monitor', 'token-monitor', 'https://github.com/Javis603/token-monitor', 'App local que mostra uso de tokens, custos, limites e sessões de mais de 57 ferramentas de IA para código.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'firecrawl/firecrawl', 'firecrawl', 'https://github.com/firecrawl/firecrawl', 'Transforma sites em Markdown e dados limpos para agentes de IA, com crawl, busca e extração.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'ahujasid/mcp-for-blender', 'mcp-for-blender', 'https://github.com/ahujasid/mcp-for-blender', 'Deixa qualquer IA controlar o Blender via MCP: cria objetos, materiais e cenas conversando.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'pouzor/homelable', 'homelable', 'https://github.com/Pouzor/homelable', 'Desenha o diagrama interativo da rede do seu homelab, com o status ao vivo de cada máquina e serviço.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'flectar/mail', 'mail', 'https://github.com/flectar/mail', 'Cliente de e-mail nativo em Rust que abre na hora e usa uns 20 MB de memória.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'anomalyco/hex', 'hex', 'https://github.com/anomalyco/hex', 'Ditado por voz que roda no seu computador, para Mac, Windows e Linux.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'stencil-hq/tern', 'tern', 'https://github.com/stencil-hq/tern', 'Terminal com abas e painéis nativo em Rust, sem Electron, com sessões que sobrevivem à janela.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'dagucloud/dagu', 'dagu', 'https://github.com/dagucloud/dagu', 'Orquestrador de tarefas self-hosted: YAML sobre seus scripts e comandos SSH, com painel e agendamento.', unixepoch());

UPDATE meta SET valor = '9' WHERE chave = 'esquema';
