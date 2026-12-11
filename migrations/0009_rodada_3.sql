-- Migration number: 0009 	 2026-12-11T12:00:00.000Z
-- Nona migração: carga da Rodada 3, preparada: nasce fechada (aberta = 0, fechada_em NULL) e abre pelo
-- /admin (POST /api/admin/rodadas/<id>/abrir); as sugestões aprovadas que esperam a próxima rodada entram
-- nessa hora. A Rodada 2 fechou em 09/12/2026 com o animation-handbook (foi para o Vol. 34 do canal).
-- Candidatos: os 8 da Rodada 2 que ainda não viraram vídeo, mais 6 do Ranking v2 de 10/12/2026 do canal
-- (sem publicados, sem alertas, commit em até 30 dias, no máximo 2 por categoria); escolha do Eddwan em 11/12/2026.
-- O id da rodada não é fixo: os candidatos usam (SELECT MAX(id) FROM rodadas), a rodada recém-criada.
-- repo em minúsculas (dono/nome); nome e url na grafia do GitHub. Datas em segundos Unix, como nas anteriores.

INSERT INTO rodadas (titulo, aberta, fechada_em, criado_em) VALUES ('Rodada 3: o próximo vídeo', 0, NULL, unixepoch());

INSERT INTO repositorios (rodada_id, repo, nome, url, resumo, criado_em) VALUES
  ((SELECT MAX(id) FROM rodadas), 'boringmarketer/boring-marketing-skills', 'boring-marketing-skills', 'https://github.com/boringmarketer/boring-marketing-skills', '32 skills gratuitas de marketing para agentes: pesquisa, posicionamento, textos, páginas, SEO, anúncios, e-mail e um pacote para negócios locais.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'artemnovitckii/claude-animation-skills', 'claude-animation-skills', 'https://github.com/artemnovitckii/claude-animation-skills', 'Seis skills do Claude Code que criam animações para reels sem filmagem: explicador 3D, palitinho, rota no mapa.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'yusufceng1z/ding', 'ding', 'https://github.com/YusufCeng1z/ding', 'Toasts com física de mola real: um único toast que se transforma, sem dependências, para React, Svelte, Vue ou DOM.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'dominikmartn/harp', 'harp', 'https://github.com/dominikmartn/harp', 'Fork do terminal Warp com barra lateral para rodar vários agentes Claude Code e Codex e ver qual precisa de você.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'helpin-ai/helpin', 'helpin', 'https://github.com/helpin-ai/helpin', 'Alternativa open source ao Intercom e ao Linear: suporte, projetos, CRM e documentos com agentes de IA.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'investbrainapp/investbrain', 'investbrain', 'https://github.com/investbrainapp/investbrain', 'Rastreador de investimentos open source em Laravel com chat com seus ativos e self-hosting.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'avdept/jellyboxplayer', 'JellyBoxPlayer', 'https://github.com/avdept/JellyBoxPlayer', 'Player de música multiplataforma para Jellyfin, Emby e Navidrome com CarPlay.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'aggib/stroq', 'Stroq', 'https://github.com/AGGIB/Stroq', 'Lê as sessões do Claude Code e do Codex, mostra que comandos vieram de texto que o agente leu e que chaves saíram da máquina, e protege as próximas com hooks locais.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'veedstudio/open-edit', 'open-edit', 'https://github.com/veedstudio/open-edit', 'CLI da VEED para criar e editar vídeos guiado por agentes de IA, com transcrição local pelo WhisperX.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'canivibecodeit/canivibecodeit', 'canivibecodeit', 'https://github.com/canivibecodeit/canivibecodeit', 'Site que diz quais SaaS pagos dá para trocar por um app feito com agente de código, com o veredito e o prompt pronto.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'dayflow-js/blossomcolorpicker', 'BlossomColorPicker', 'https://github.com/dayflow-js/BlossomColorPicker', 'Seletor de cores em forma de flor para a web, com versões para JavaScript puro, React, Vue, Svelte e Angular.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'cloudflare/kumo', 'kumo', 'https://github.com/cloudflare/kumo', 'Biblioteca de componentes React acessíveis da Cloudflare, baseada no Base UI, com uma CLI de documentação.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'lance0/ttl', 'ttl', 'https://github.com/lance0/ttl', 'Diagnóstico de rede no terminal que vai além do traceroute: MTU, NAT, rotas instáveis e pontos de troca de tráfego.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'ryze-ai-adgent/open-seo-mcp-claude-skills', 'open-seo-mcp-claude-skills', 'https://github.com/Ryze-AI-Adgent/open-seo-mcp-claude-skills', 'Skills e servidor MCP gratuitos de SEO e GEO, com dados do Search Console e do DataForSEO.', unixepoch());

UPDATE meta SET valor = '8' WHERE chave = 'esquema';
