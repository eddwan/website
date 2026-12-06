# Instruções para agentes de código

Site pessoal do Eddwan (eddwan.com): Astro 7 estático, conteúdo em Markdown, deploy no Cloudflare Workers. Visão geral no [README](README.md), regras de contribuição em [CONTRIBUTING.md](CONTRIBUTING.md).

- Textos da interface e commits em português do Brasil.
- Rodar: `npm run dev` (porta 4321); conferir: `npm run build` (o CI roda `npm run cf:check`).
- Não invente fatos do currículo nem do portfólio (`src/data/perfil.ts`, `src/content/portfolio/`): só o que o Eddwan confirmou.
- Posts (`src/content/blog/`) seguem o esquema de `src/content.config.ts`; tags novas passam primeiro pelo mapa `src/data/tags.json`.
- Sem dependências novas, rastreadores ou scripts de terceiros sem o OK do Eddwan.
- Nunca ponha segredos no repositório: o token da Cloudflare fica só nos secrets do GitHub, e os segredos do Worker (`wrangler.jsonc` lista os nomes) ficam só no `wrangler secret` e, para rodar local, no `.dev.vars`.
- Trabalho na `develop`; a `main` é o que está no ar (merge na `main` = deploy).
- Docs do Astro: https://docs.astro.build

## Segredos (o repositório é trabalhado ao vivo)

O site é construído em lives com a tela compartilhada: tudo o que aparece no terminal ou no editor pode ir parar no YouTube.

- Nunca abra, leia, liste, `cat` ou mostre o `.dev.vars`, o `cookies.txt` nem a pasta `.wrangler/`, e nunca cite valores deles. Para conferir que um segredo existe, só pelo nome: `npx wrangler secret list` (produção) ou `grep -c '^NOME=' .dev.vars` (local).
- Nunca peça nem aceite segredo colado na conversa. Para cadastrar, quem digita é o Eddwan, com a entrada oculta: `npx wrangler secret put NOME`; valores aleatórios saem direto do gerador, sem passar pela tela: `openssl rand -hex 32 | npx wrangler secret put NOME`.
- Não imprima segredos, tokens de sessão, cookies nem `email_hmac` em logs, testes ou saída de `curl` (nada de `-v` com cabeçalho `Cookie` ou `Authorization`). Nos testes, use valores obviamente falsos.
- Não rode `wrangler whoami` nem comandos que mostrem e-mail, ID da conta ou URL de painel com ID.
- Nos testes de login, use endereços `@example.com` ou o e-mail público do site, nunca um e-mail pessoal.
- O `EMAIL_PEPPER` não muda sem migração: trocar o valor desliga todas as contas (o `email_hmac` deixa de bater). Para trocar, guarde o antigo como `EMAIL_PEPPER_ANTIGO` e regrave o hash de cada conta no próximo login.
- Se um segredo aparecer na tela ou numa saída, avise na hora para ele ser trocado; não continue como se nada tivesse acontecido.
