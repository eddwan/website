-- Migration number: 0008 	 2026-12-05T00:15:42.418Z
-- Oitava migração: carga da Rodada 2 (Live 10, issue #24), preparada: nasce fechada (aberta = 0,
-- fechada_em NULL) e abre pelo /admin (POST /api/admin/rodadas/<id>/abrir).
-- Candidatos de live-10-candidatos.json, proposta da Live 10 tirada do Ranking v2 de 01/12/2026 do canal
-- (sem publicados, sem alertas, commit em até 30 dias, no máximo 2 por categoria) mais o
-- boring-marketing-skills, empatado na rodada de teste; confirmados pelo Eddwan em 04/12/2026.
-- O id da rodada não é fixo: os candidatos usam (SELECT MAX(id) FROM rodadas), a rodada recém-criada.
-- repo em minúsculas (dono/nome); nome e url na grafia do GitHub. Datas em segundos Unix, como nas anteriores.

INSERT INTO rodadas (titulo, aberta, fechada_em, criado_em) VALUES ('Rodada 2: o próximo vídeo', 0, NULL, unixepoch());

INSERT INTO repositorios (rodada_id, repo, nome, url, resumo, criado_em) VALUES
  ((SELECT MAX(id) FROM rodadas), 'copilotkit/opendots', 'OpenDots', 'https://github.com/CopilotKit/OpenDots', 'Colegas de trabalho de IA sempre ligados que circulam entre texto, chamadas e Slack.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'aggib/stroq', 'Stroq', 'https://github.com/AGGIB/Stroq', 'Lê as sessões do Claude Code e do Codex, mostra que comandos vieram de texto que o agente leu e que chaves saíram da máquina, e protege as próximas com hooks locais.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'rivet-dev/open-orange', 'open-orange', 'https://github.com/rivet-dev/open-orange', 'Roda Cloudflare Workers e Durable Objects sem mudar o código na AWS, no Google Cloud, no Azure ou no seu próprio servidor.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'helpin-ai/helpin', 'helpin', 'https://github.com/helpin-ai/helpin', 'Alternativa open source ao Intercom e ao Linear: suporte, projetos, CRM e documentos com agentes de IA.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'artemnovitckii/claude-animation-skills', 'claude-animation-skills', 'https://github.com/artemnovitckii/claude-animation-skills', 'Seis skills do Claude Code que criam animações para reels sem filmagem: explicador 3D, palitinho, rota no mapa.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'yusufceng1z/ding', 'ding', 'https://github.com/YusufCeng1z/ding', 'Toasts com física de mola real: um único toast que se transforma, sem dependências, para React, Svelte, Vue ou DOM.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'avdept/jellyboxplayer', 'JellyBoxPlayer', 'https://github.com/avdept/JellyBoxPlayer', 'Player de música multiplataforma para Jellyfin, Emby e Navidrome com CarPlay.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'pauljoda/prismedia', 'Prismedia', 'https://github.com/pauljoda/Prismedia', 'Biblioteca de mídia self-hosted para filmes, séries, música, livros, quadrinhos e imagens.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'dominikmartn/harp', 'harp', 'https://github.com/dominikmartn/harp', 'Fork do terminal Warp com barra lateral para rodar vários agentes Claude Code e Codex e ver qual precisa de você.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'kunchenguid/runner-up', 'runner-up', 'https://github.com/kunchenguid/runner-up', 'Runners do GitHub Actions nas suas próprias máquinas, com um contêiner ou VM novo por job, para zerar a conta de CI na nuvem.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'investbrainapp/investbrain', 'investbrain', 'https://github.com/investbrainapp/investbrain', 'Rastreador de investimentos open source em Laravel com chat com seus ativos e self-hosting.', unixepoch()),
  ((SELECT MAX(id) FROM rodadas), 'boringmarketer/boring-marketing-skills', 'boring-marketing-skills', 'https://github.com/boringmarketer/boring-marketing-skills', '32 skills gratuitas de marketing para agentes: pesquisa, posicionamento, textos, páginas, SEO, anúncios, e-mail e um pacote para negócios locais.', unixepoch());

UPDATE meta SET valor = '7' WHERE chave = 'esquema';
