---
titulo: 'Live 10: a votação abriu ao público'
descricao: 'Última das 10 lives em que eu construo, ao vivo e com o Claude Code, a votação open source do eddwan.com. E-mail descartável barrado, a Brevo de reserva quando a cota do Resend acaba, página de privacidade com "apagar minha conta", alerta de uso perto dos limites grátis, uma revisão de segurança que achou um furo, e a rodada 2 aberta no ar. Com a gravação, o código e os prompts que eu usei.'
data: 2026-12-04
tipo: artigo
tags: [programação, claude code, open source, cloudflare, segurança]
youtube:
  id: rdVk_NBtiWE
fontes:
  - titulo: 'Issue #24: endurecimento e abertura da votação'
    url: https://github.com/eddwan/website/issues/24
  - titulo: 'Issue #25: página de privacidade da votação'
    url: https://github.com/eddwan/website/issues/25
  - titulo: 'Issue #26: lista de domínios de e-mail descartável'
    url: https://github.com/eddwan/website/issues/26
  - titulo: 'PR #87: endurecimento e abertura da votação'
    url: https://github.com/eddwan/website/pull/87
  - titulo: 'disposable-email-domains (CC0 1.0)'
    url: https://github.com/disposable-email-domains/disposable-email-domains
  - titulo: 'Resend, limites de envio'
    url: https://resend.com/docs/api-reference/rate-limit
  - titulo: 'Brevo, envio de e-mail transacional pela API'
    url: https://developers.brevo.com/reference/sendtransacemail
  - titulo: 'Cloudflare Workers, segredos'
    url: https://developers.cloudflare.com/workers/configuration/secrets/
rascunho: false
---

Esta é a última das 10 lives em que eu construo a votação open source do eddwan.com, onde quem assiste vota nos repositórios dos próximos vídeos. Na [Live 9](/blog/live-9-votos-do-d1-na-planilha), o voto saiu do site e entrou na planilha que escolhe os vídeos do canal. Na sexta, 04/12, a votação abriu para qualquer pessoa: **[eddwan.com/votacao](/votacao)**.

A arquitetura completa está no [post de apresentação](/blog/vou-construir-uma-votacao-open-source-com-custo-zero-a-arquitetura-peca-por-peca), cada live teve a sua issue no [GitHub Project](https://github.com/users/eddwan/projects/5), e o caminho inteiro está na [página de progresso da votação](/votacao/progresso).

## O que ficou pronto

- **E-mail descartável não entra**: uma lista aberta com 10.520 domínios de e-mails que duram dez minutos.
- **A Brevo de reserva**, só para quando o Resend avisa que a cota grátis acabou.
- **A página de [privacidade](/privacidade)** e o botão **"Apagar minha conta"**, que leva a conta, os votos, as sugestões e as sessões.
- **O cartão "Uso hoje" no `/admin`**, com aviso no log a partir de 80% dos limites grátis.
- **A rodada 2**, com 12 candidatos, e o botão "Abrir" no admin.
- **A revisão de segurança**, que achou um jeito de votar várias vezes com a mesma caixa de e-mail. Consertado antes de abrir.

Tudo entrou pelo PR [#87](https://github.com/eddwan/website/pull/87), com 77 testes passando, e foi para o ar durante a live. A "Rodada 2: o próximo vídeo" está aberta, e o mais votado entra na pauta do canal.

## De "funciona" para "aguenta gente"

Até aqui, quem usava a votação era quem assistia às lives. Funcionar com vinte pessoas conhecidas é diferente de funcionar com qualquer um. Das seis peças da live, cinco são sobre o que acontece quando dá errado: e-mail falso, cota que acaba, gente que quer ir embora, limite grátis estourando e alguém tentando quebrar.

E duas delas eram issues abertas para a comunidade desde o começo da série: a lista de descartáveis ([#26](https://github.com/eddwan/website/issues/26)) e a página de privacidade ([#25](https://github.com/eddwan/website/issues/25)). Ninguém pegou, então viraram código ao vivo.

## E-mail descartável não entra

Um voto por pessoa só vale se uma pessoa não tiver mil e-mails. Existem sites que dão um endereço que dura dez minutos, sem cadastro: perfeito para fraudar uma votação.

A defesa é a [disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains), uma lista mantida pela comunidade e em domínio público (CC0 1.0), então dá para copiar para dentro do projeto. Um script baixa a lista e grava `src/data/emails-descartaveis.json`, e `npm run atualizar-descartaveis` refaz quando eu quiser.

A conferência sobe pelos domínios-pai, rótulo por rótulo. Assim `a.b.mailinator.com` cai pela regra de `mailinator.com`, mas `naomailinator.com` não:

```ts
export function eDescartavel(email: string): boolean {
  const arroba = email.lastIndexOf('@');
  if (arroba < 0) return false;
  let dominio = email.slice(arroba + 1).trim().toLowerCase().replace(/\.$/, '');
  if (!dominio) return false;

  dominios ??= new Set(lista.dominios);
  for (;;) {
    if (dominios.has(dominio)) return true;
    const ponto = dominio.indexOf('.');
    if (ponto < 0) return false;
    dominio = dominio.slice(ponto + 1);
  }
}
```

O detalhe que importa é a ordem: a recusa vem **antes do Turnstile e antes de gerar o código**. Um e-mail descartável não gasta nem a verificação de robô nem um envio da cota. E o log não leva o e-mail nem o domínio.

O custo: o Worker cresceu uns 230 KiB (63 KiB comprimido) por causa da lista. O `Set` só é montado na primeira consulta, então as outras rotas não pagam por ele.

## A Brevo de reserva

O código de login sai pelo Resend. No plano grátis, são 100 e-mails por dia e 3.000 por mês. Se um vídeo trouxer duzentas pessoas no mesmo dia, a centésima primeira não consegue entrar.

O Resend avisa do jeito certo: responde 429 com o motivo escrito, `daily_quota_exceeded` ou `monthly_quota_exceeded`. Só nesse caso o mesmo e-mail sai pela [Brevo](https://www.brevo.com), que no plano grátis dá mais 300 por dia. Se o Resend der outro erro, por exemplo um endereço inválido, trocar de serviço não resolve nada, e continua sendo erro.

A conta da Brevo foi criada na live, com o cadastro e a chave fora da tela. Para ela poder mandar e-mail como eddwan.com, entraram dois registros no DNS da Cloudflare: o código que prova que a conta é dona do domínio e o DKIM, com a nuvem cinza ("DNS only"). Com a nuvem laranja, a Cloudflare responde outra coisa no lugar e a assinatura falha. O DMARC não foi criado de novo: já existia desde o Resend, e dois registros de DMARC no mesmo nome invalidam os dois.

A chave entrou como segredo, com `npx wrangler secret put BREVO_API_KEY`, e o nome foi para a lista `secrets.required` do `wrangler.jsonc`. Se um dia ela sumir, o deploy falha dizendo qual falta, em vez de subir um site sem reserva.

E por que não mandar sempre pelos dois, para garantir? Porque a pessoa receberia dois códigos, e o primeiro deixaria de valer.

## Privacidade e "apagar minha conta"

Desde a [Live 5](/blog/live-5-login-por-codigo-de-6-digitos), o e-mail nunca fica guardado: o banco tem só um hash com chave secreta, que reconhece a pessoa no próximo login mas não volta a ser e-mail. Só que isso nunca tinha sido escrito num lugar que uma pessoa normal lê. Agora está na [/privacidade](/privacidade): o que a votação guarda, por quanto tempo, quem processa e que não há cookie de rastreamento.

E o botão. A LGPD garante o direito de pedir a eliminação dos dados, e o jeito mais honesto de cumprir é a pessoa não precisar pedir. Na `/votacao`, "Apagar minha conta" abre uma confirmação: digita APAGAR e acabou.

Por trás, o `DELETE /api/eu` apaga só duas coisas: os códigos de login e o usuário. O resto sai sozinho, pelo `ON DELETE CASCADE` que as tabelas têm desde as primeiras migrações:

```sql
usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
```

Sessões, votos e sugestões vão junto. Mas cascade só vale se o banco aplicar as chaves estrangeiras, então um teste confere isso no D1 local antes de confiar (`PRAGMA foreign_keys` tem que dar 1). Um candidato que veio de sugestão aprovada continua na rodada: ele é público, não é dado da pessoa. E o placar é recalculado, porque os votos dela saíram.

## Avisar antes de estourar

O limite que dói primeiro não é o da Cloudflare: são os 100 e-mails por dia do Resend. E o Resend conta isso de graça: cada resposta de envio traz os cabeçalhos `x-resend-daily-quota` e `x-resend-monthly-quota`.

O Worker guarda esses números na tabela `meta` que já existia (sem migração nova), depois de responder, sem atrasar o login. Passando de 80% do dia ou do mês, escreve um aviso no log uma vez por dia. E o `/admin` ganhou o cartão "Uso hoje", com barras para o Resend e a Brevo, o total de contas, os votos da rodada aberta e as sugestões esperando moderação.

Custo do site até aqui, com banco, login e tudo: zero. Só o domínio, que eu já pagava.

## A rodada 2 e o botão Abrir

A rodada 2 entrou no banco do mesmo jeito que a de teste, na Live 6: por uma migração, um arquivo SQL que fica no repositório e que qualquer pessoa pode ler para saber quem eram os candidatos. Ela nasce **preparada**: fechada e sem data de fechamento, como ficou definido na Live 9.

```sql
INSERT INTO rodadas (titulo, aberta, fechada_em, criado_em) VALUES ('Rodada 2: o próximo vídeo', 0, NULL, unixepoch());
```

Os candidatos usam `(SELECT MAX(id) FROM rodadas)` em vez de um id fixo, porque o banco local e o do ar não têm os mesmos números. São 12: onze repositórios do topo do ranking do canal que ainda não apareceram em vídeo (sem nenhum alerta, com commit nos últimos 30 dias e no máximo dois por categoria), mais o boring-marketing-skills, que empatou na rodada de teste e ganhou a revanche.

No `/admin`, cada rodada preparada ganhou o botão "Abrir", com confirmação, e desabilitado se outra rodada já estiver aberta. Na `/votacao`, o aviso com data fixa virou um texto que não envelhece.

## A revisão de segurança

Em dez lives, cada parte foi revisada quando nasceu. A última revisão foi do conjunto, com olho de atacante, procurando o que passa entre uma parte e outra. O pedido era um relatório, sem mexer em nada, e eu decidia o que era crítico.

Saíram dois consertos antes de abrir.

**Uma caixa de e-mail, uma conta.** `fulano+1@gmail.com`, `fulano+2@gmail.com` e `f.ulano@gmail.com` chegam na mesma caixa, mas viravam três contas diferentes. Era um jeito de votar várias vezes sem nenhum e-mail descartável. Agora a chave da conta sai da forma canônica do endereço:

```ts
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
```

O "+" só é cortado em provedores conhecidos por ter alias (Gmail, Outlook, Hotmail, iCloud, Proton, Fastmail e parecidos). Num domínio qualquer, `a+b@empresa.com` pode ser outra pessoa, e juntar os dois daria ao `a@` a conta do `a+b@`. O código continua indo para o endereço digitado; só a chave da conta muda. O efeito colateral: quem já tinha entrado com `+alias` ou com pontos num Gmail ganha uma conta nova no próximo login.

**O `EMAIL_MODO=console` voltou a valer no local.** Desde que os segredos foram declarados no `wrangler.jsonc`, na Live 9, o `.dev.vars` só carrega os nomes da lista. O modo que imprime o código no terminal, em vez de mandar e-mail, tinha parado de funcionar sem ninguém perceber. Ele foi para as `vars`, com o valor `resend` no ar.

O resto do relatório virou issue para a comunidade: tirar a página de teste do Turnstile ([#81](https://github.com/eddwan/website/issues/81)), os cabeçalhos `nosniff` ([#82](https://github.com/eddwan/website/issues/82)) e Content-Security-Policy ([#83](https://github.com/eddwan/website/issues/83)), e três avisos do `npm audit` em dependências indiretas ([#84](https://github.com/eddwan/website/issues/84), [#85](https://github.com/eddwan/website/issues/85) e [#86](https://github.com/eddwan/website/issues/86)).

## Os prompts que eu usei

Os seis pedidos eu levei prontos no roteiro e colei no Claude Code. Entre um e outro, eu conferia o resultado e pedia o commit.

**1. E-mails descartáveis:**

```text
Leia as issues #24 e #26 (gh issue view) e a função entrar no worker/index.ts.
Bloqueie e-mails descartáveis no login:
- scripts/atualizar-descartaveis.mjs baixa https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf
  e grava src/data/emails-descartaveis.json com { fonte, licenca: "CC0 1.0", atualizado_em, dominios: [...] } (minúsculas, sem repetidos,
  em ordem); atalho npm run atualizar-descartaveis. Rode uma vez e me diga quantos domínios vieram;
- worker/descartaveis.ts exporta eDescartavel(email): pega o domínio depois do último @ e confere ele e cada domínio-pai
  (a.b.mailinator.com -> b.mailinator.com -> mailinator.com) num Set montado uma vez por isolate;
- em entrar, logo depois da validação de formato e ANTES do Turnstile: descartável responde 400
  { ok: false, erro: "Use um e-mail permanente. E-mails temporários não podem votar." }, e o log não leva o e-mail nem o domínio;
- a tela de entrar mostra essa mensagem como os outros erros;
- testes em node:test: descartável, subdomínio de descartável, gmail.com, domínio parecido mas diferente (ex.: notmailinator.com não pode cair
  pela regra de mailinator.com) e e-mail sem @.
Me mostre o tamanho que o JSON acrescenta ao Worker depois do build (o dry-run do deploy mostra).
```

**2. A Brevo de reserva:**

```text
Em worker/email.ts, acrescente a Brevo como reserva do Resend, sem SDK:
- enviarCodigo tenta o Resend como hoje. Se a resposta for 429 com name daily_quota_exceeded ou monthly_quota_exceeded,
  manda o mesmo e-mail pela Brevo: POST https://api.brevo.com/v3/smtp/email, cabeçalho api-key: env.BREVO_API_KEY,
  corpo { sender: { name: "eddwan.com", email: "login@eddwan.com" }, to: [{ email }], subject, textContent, htmlContent },
  com o mesmo timeout de 10 s. Qualquer outro erro do Resend continua sendo erro (não troca de serviço);
- se a Brevo também falhar, o erro diz os dois motivos, sem o endereço (mesma limpeza de hoje);
- o log de sucesso diz o serviço: "código enviado (resend)" ou "código enviado (brevo, cota do Resend acabou)";
- BREVO_API_KEY entra em secrets.required no wrangler.jsonc, no .dev.vars.example e no README; regenere os tipos;
- EMAIL_MODO=console continua sem mandar nada.
Testes em node:test com fetch falso (injetável, como o buscarChaves do access.ts): Resend ok; Resend 429 daily_quota_exceeded -> Brevo;
Resend 422 -> erro sem chamar a Brevo; os dois falham -> erro com os dois motivos e sem o e-mail.
```

**3. Privacidade e apagar a conta:**

```text
Leia a issue #25, as migrações (veja quais tabelas têm ON DELETE CASCADE para usuarios) e as rotas /api/eu e /api/sair.
1. DELETE /api/eu (com sessão; sem sessão 401): num env.DB.batch, apaga codigos do email_hmac do usuário e depois o usuário;
   sessões, votos, sugestões e envios_sugestao saem pelo cascade (confira que o D1 aplica foreign keys e prove com um teste no local).
   Candidatos que vieram de sugestão aprovada ficam na rodada. Limpa o cache do placar e responde 200 com o cookie de sessão apagado.
   O CSRF por Origin que já existe vale aqui. Log sem e-mail nem id.
2. Na /votacao, perto do "Sair": "Apagar minha conta", que abre um <dialog> explicando o que some (votos, sugestões, sessões) e pede
   para digitar APAGAR para confirmar. Depois, volta para a tela de entrar com "Sua conta foi apagada".
3. Página src/pages/privacidade.astro no estilo do site, em português simples: o que guardamos (hash do e-mail, nunca o e-mail;
   votos; sugestões; sessões de 30 dias; códigos de 10 minutos), quem processa (Cloudflare, Resend e Brevo só para mandar o código),
   nenhum cookie de rastreamento (só o de sessão), como apagar tudo (o botão) e a data da última atualização.
   Link no rodapé e na tela de entrar. Me mostre o texto antes de criar a página.
Testes: apagar com sessão (some o usuário, os votos e a sessão; o placar muda), sem sessão (401), e o candidato aprovado continua.
```

**4. O alerta de uso:**

```text
Alerta de uso perto dos limites grátis, sem dependência nem migração nova:
- em worker/email.ts, depois de cada envio pelo Resend, leia x-resend-daily-quota e x-resend-monthly-quota (quando vierem) e devolva
  junto do resultado; em entrar, grave na tabela meta (chaves uso_resend_dia, uso_resend_mes, uso_em) com ctx.waitUntil, sem atrasar
  a resposta; envio pela Brevo soma 1 em uso_brevo_dia (zera quando o dia UTC muda, como a cota do Resend);
- passando de 80% do dia (100) ou do mês (3000), console.warn uma vez por dia (sem e-mail de ninguém);
- GET /api/admin/uso (atrás do verificarAccess): esses números, os limites, o total de contas, os votos da rodada aberta e as
  sugestões pendentes;
- no /admin, um cartão "Uso hoje" no topo com barras (amarelo a partir de 80%, vermelho a partir de 95%).
Teste da rota com o token assinado de teste. Me mostre no local com números de exemplo gravados na meta.
```

**5. A rodada 2:**

```text
Crie a rodada 2 e o botão de abrir:
- npx wrangler d1 migrations create eddwan-votos rodada_2: a migração cria a rodada "Rodada 2: o próximo vídeo" FECHADA
  (aberta = 0, fechada_em NULL, ou seja, preparada) e os 12 candidatos de live-10-candidatos.json (repo em minúsculas, nome, url, resumo),
  no mesmo estilo da 0004_rodada_teste.sql. Não fixe o id da rodada: use (SELECT MAX(id) FROM rodadas) depois do INSERT.
  Esquema '7' na meta. Comente de onde vieram os candidatos;
- no /admin, seção Rodadas: botão "Abrir" nas rodadas preparadas, com <dialog> de confirmação, chamando POST /api/admin/rodadas/<id>/abrir;
  desabilitado, com o motivo, se outra rodada estiver aberta; depois de abrir, a lista atualiza e o aviso diz quantos candidatos entraram
  (contando as sugestões aprovadas que esperavam);
- na /votacao, troque PROXIMA_RODADA por "A próxima rodada abre em breve. Acompanhe pelo canal." (sem data fixa).
Aplique a migração no local. Como no local não tem Access (o /admin recusa), mostre o botão Abrir no /admin?previa e abra a rodada 2
no banco local com wrangler d1 execute --local (o mesmo UPDATE da rota). Depois me mostre a /votacao com os 12.
```

**6. A revisão de segurança:**

```text
Revisão final de segurança antes de abrir a votação ao público. Leia worker/*.ts, as migrações e as páginas /entrar, /votacao e /admin.
Confira, e me dê uma tabela com item, onde, situação (ok / risco) e gravidade:
- toda rota que muda algo exige sessão (ou Access, no admin) e passa pelo CSRF por Origin; cookie HttpOnly, Secure, SameSite=Lax;
- todo SQL usa bind (nenhum valor do usuário concatenado);
- limites: entrar, verificar, votar e sugerir têm limite; o código de 6 dígitos tem tentativas contadas e vence em 10 minutos;
- nenhum log ou resposta leva e-mail, código, token, usuario_id ou segredo;
- texto vindo do usuário ou do GitHub entra na página só com textContent;
- respostas da API com Cache-Control certo (nada de sessão em cache) e as páginas com os cabeçalhos de segurança que o site já usa;
- npm audit --omit=dev.
Não mude nada ainda. Depois me diga o que é crítico para corrigir antes de abrir; o resto eu viro issue.
```

O que funcionou bem nesses pedidos:

- **Dizer onde a checagem entra, não só o que ela faz.** "ANTES do Turnstile" transformou o bloqueio de descartáveis numa economia de cota, e não só numa regra.
- **Dizer quando NÃO agir.** "Qualquer outro erro do Resend continua sendo erro" evitou uma reserva que esconderia problemas de verdade.
- **Pedir a prova, não a promessa.** "Confira que o D1 aplica foreign keys e prove com um teste" trocou um "o cascade cuida" por uma linha que falha se não cuidar.
- **Separar achar de consertar.** "Não mude nada ainda" na revisão deixou eu ver a tabela inteira e decidir o que era crítico, em vez de receber vinte mudanças de uma vez.

## Dez de dez

Em dez lives, um site estático virou uma votação de verdade, no plano grátis da Cloudflare e com o código aberto:

1. [O catálogo dos repositórios](/blog/live-1-catalogo-dos-repositorios-da-votacao-open-source)
2. [A página de repositórios com busca e filtros](/blog/live-2-pagina-de-repositorios-com-busca-e-filtros)
3. [A API e o banco D1](/blog/live-3-api-e-banco-d1-na-cloudflare)
4. [As tabelas do login e o Turnstile](/blog/live-4-tabelas-do-login-e-turnstile-na-cloudflare)
5. [O login por código de 6 dígitos](/blog/live-5-login-por-codigo-de-6-digitos)
6. [Os votos e o placar](/blog/live-6-votos-e-placar-da-votacao)
7. [As sugestões validadas no GitHub](/blog/live-7-sugestoes-validadas-no-github)
8. [A página de admin com o Cloudflare Access](/blog/live-8-pagina-de-admin-com-cloudflare-access)
9. [Os votos do D1 na planilha do canal](/blog/live-9-votos-do-d1-na-planilha)
10. A abertura ao público, este post.

Todas as gravações estão na [playlist das lives](https://www.youtube.com/playlist?list=PLLLxfFxj0SxY).

## E agora

A rodada 2 está aberta em **[eddwan.com/votacao](/votacao)**. Entra com o seu e-mail, vota e sugere repositórios novos. O mais votado entra na pauta do próximo vídeo, e eu conto o resultado no canal.

E o código continua aberto. Tem issue esperando por você, das que saíram da revisão de segurança até as de acessibilidade e de testes. Mande um PR para a `develop` (veja o [CONTRIBUTING.md](https://github.com/eddwan/website/blob/main/CONTRIBUTING.md)). Achou uma falha? O [SECURITY.md](https://github.com/eddwan/website/blob/main/SECURITY.md) diz como avisar sem expor.

O código foi escrito ao vivo com o Claude Code, com cada passo revisado por mim na tela antes do commit.
