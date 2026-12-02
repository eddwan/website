---
titulo: 'Live 9: os votos do D1 na planilha do canal'
descricao: 'Nona das 10 lives em que eu construo, ao vivo e com o Claude Code, a votação open source do eddwan.com. Os votos saíram do banco e foram para a planilha que escolhe os vídeos do canal, viraram um critério de 10% no ranking, e a rodada de teste fechou no ar, com placar final na /votacao. Com a gravação, o código, os prompts que eu usei e o que vem na última live.'
data: 2026-12-01
tipo: artigo
tags: [programação, claude code, open source, cloudflare, python]
youtube:
  id: 1Pjb18mvGGE
fontes:
  - titulo: 'Issue #23: votos de volta para a planilha'
    url: https://github.com/eddwan/website/issues/23
  - titulo: 'PR #70: exportar o placar das rodadas do D1'
    url: https://github.com/eddwan/website/pull/70
  - titulo: 'PR #71: gestão de rodadas e placar final'
    url: https://github.com/eddwan/website/pull/71
  - titulo: 'PR #73: ACCESS_AUD e ACCESS_EQUIPE como segredos'
    url: https://github.com/eddwan/website/pull/73
  - titulo: 'Cloudflare D1, wrangler d1 execute'
    url: https://developers.cloudflare.com/workers/wrangler/commands/#d1-execute
  - titulo: 'Cloudflare Workers, segredos'
    url: https://developers.cloudflare.com/workers/configuration/secrets/
  - titulo: 'openpyxl, documentação'
    url: https://openpyxl.readthedocs.io/
rascunho: false
---

Esta é a nona das 10 lives em que eu construo a votação open source do eddwan.com, onde quem assiste vai votar nos repositórios dos próximos vídeos. Na [Live 8](/blog/live-8-pagina-de-admin-com-cloudflare-access), entrou a moderação: a sugestão aprovada vira candidata. Na terça, 01/12, o voto finalmente saiu do site e chegou onde importa: na planilha que escolhe os vídeos do canal.

A arquitetura completa está no [post de apresentação](/blog/vou-construir-uma-votacao-open-source-com-custo-zero-a-arquitetura-peca-por-peca), cada live tem a sua issue no [GitHub Project](https://github.com/users/eddwan/projects/5), e o andamento fica na [página de progresso da votação](/votacao/progresso).

## O que ficou pronto

- **`scripts/exportar-votos.mjs`**, que tira o placar de todas as rodadas do D1 com o `wrangler`, só com contagens.
- **A coluna "Votos da comunidade"** na planilha do canal, escrita por um script em Python.
- **O critério Comunidade**, com peso de 10% no ranking que monta as listas.
- **A gestão de rodadas** no admin: criar, abrir e fechar, com a sétima migração do banco.
- **Na `/votacao`**, sem rodada aberta, o placar final da última rodada, com os vencedores em destaque.
- **O conserto do deploy** que apagava a configuração do Cloudflare Access.

O código do site entrou pelos PRs [#70](https://github.com/eddwan/website/pull/70), [#71](https://github.com/eddwan/website/pull/71) e [#73](https://github.com/eddwan/website/pull/73) e foi para o ar durante a live. No ar, o [eddwan.com/api/saude](https://eddwan.com/api/saude) agora responde `"esquema":"6"`. E a rodada de teste fechou às 21h22, empatada: [boring-marketing-skills](https://github.com/boringmarketer/boring-marketing-skills) e [Dayflow](https://github.com/JerryZLiu/Dayflow), com 1 voto cada.

## O banco é o dono, a planilha é cópia

Desde o começo do canal, quem escolhe os repositórios de cada lista é uma planilha. São mais de mil repositórios, cada um com notas e métricas do GitHub, e um ranking calculado a partir delas. A pergunta da live era: como o voto de vocês entra nisso?

A regra que guiou tudo: **o banco é o dono dos votos, e a planilha recebe uma cópia.** Ninguém edita votos na planilha. Se a cópia ficar velha ou errada, é só exportar de novo e sobrescrever. O contrário, a planilha inteira morar no banco, seria trocar um fluxo que funciona há 32 volumes por outro que ainda não existe.

O caminho do voto ficou assim:

1. **No site:** `exportar-votos.mjs` lê o D1 e grava um JSON só com as contagens.
2. **No canal:** um script leva essas contagens para a coluna W da planilha.
3. **No ranking:** a reclassificação usa a coluna como mais um critério.

Tudo isso roda no meu computador, fora da Cloudflare. A votação no ar continua sem saber que a planilha existe.

## Exportar sem rota nova na API

A primeira ideia seria uma rota `/api/admin/exportar`. Mas uma rota é mais uma porta para proteger, e quem precisa dos dados sou eu, uma vez por rodada. O `wrangler` já sabe falar com o D1, local ou no ar:

```sql
SELECT r.id AS rodada_id, r.titulo, r.aberta,
       lower(c.repo) AS repo, c.nome, c.url,
       COUNT(v.repo) AS votos
FROM rodadas r
LEFT JOIN repositorios c ON c.rodada_id = r.id
LEFT JOIN votos v ON v.rodada_id = c.rodada_id AND v.repo = c.repo
GROUP BY r.id, c.repo
ORDER BY r.id, votos DESC, lower(c.repo)
```

Os dois `LEFT JOIN` garantem que candidato sem voto aparece com 0, em vez de sumir. E a consulta não toca na tabela de usuários nem no `usuario_id` dos votos: sai só quantos votos cada repositório teve, nunca quem votou.

O script chama o `wrangler` direto pelo Node, com os argumentos em lista e sem passar pelo shell, então o SQL não precisa de aspas escapadas. Ele esconde a saída do `wrangler` e imprime uma linha por rodada:

```bash
npm run exportar-votos -- --remote --saida ../youtube-channel/dados/votos-comunidade.json
# Rodada 1 (aberta): 13 candidatos, 2 votos
```

O banco local e o do ar deram resultados diferentes, e isso foi bom de ver na tela: no local, 12 candidatos e 5 votos de teste; no ar, 13 candidatos (o 13º é a primeira sugestão aprovada na Live 8) e 2 votos de verdade.

## A coluna W

A planilha é um `.xlsx` com fórmulas e formatação em várias abas. O script em Python usa o openpyxl abrindo o arquivo normal, sem `data_only`. Abrir com `data_only` lê os valores calculados no lugar das fórmulas e, ao salvar, as fórmulas somem.

O casamento entre o JSON e a planilha é pelo link do GitHub. Só que link escrito à mão vem de todo jeito: com `www.`, com `.git`, com barra no fim, com maiúscula. Antes de comparar, tudo vira `dono/nome` em minúsculas:

```python
def dono_nome(link):
    """'https://github.com/Dono/Nome.git/' -> 'dono/nome' (None se não for repositório do GitHub)."""
    texto = re.sub(r'[?#].*$', '', str(link or '').strip())
    m = re.match(r'^(?:https?://)?(?:www\.)?github\.com/([^/\s]+)/([^/\s]+?)(?:\.git)?/*$', texto, re.I)
    return f'{m[1]}/{m[2]}'.lower() if m else None
```

As regras do script:

- **A coluna inteira é apagada e reescrita a cada execução.** Como é cópia do banco, não existe "somar ao que já estava".
- **Os votos de todas as rodadas são somados** por repositório.
- **Candidato que não está na planilha entra no fim**, como lote novo, para eu completar as notas depois.
- **`--simular` mostra o que mudaria sem gravar**, e a versão de verdade faz uma cópia da planilha antes de salvar.
- **A saída só mostra repositório e votos.** A planilha tem colunas de anotação interna que não devem aparecer na tela de uma live, e o script nem lê essas colunas.

## Quanto vale um voto

Com a coluna pronta, faltava o voto pesar. O ranking do canal já tinha 7 critérios: Apelo e Utilidade, que eu dou à mão, e Popularidade, Atividade, Visual, Documentação e Maturidade, medidos no GitHub. Entrou o oitavo, Comunidade, com 10%, e os outros abriram espaço:

| Critério | Antes | Agora |
|---|---|---|
| Apelo | 20% | 18% |
| Utilidade | 20% | 18% |
| Popularidade | 15% | 13% |
| Atividade | 15% | 14% |
| Visual | 15% | 14% |
| Documentação | 10% | 9% |
| Maturidade | 5% | 4% |
| **Comunidade** | | **10%** |

A nota segue a escala de 1 a 5 dos outros critérios. Sem voto, 1; com voto, proporcional ao mais votado:

```python
def comunidade(votos, maximo):
    """Nota 1 sem voto; com voto, 1 + 4 * votos / maior número de votos (o mais votado fica com 5)."""
    if not votos or not maximo:
        return 1
    return round(1 + 4 * votos / maximo, 2)
```

E o script não roda se os pesos não somarem 1.

O teste foi com a boring-marketing-skills, que está na planilha e nunca apareceu num vídeo. Antes, ela estava na posição 477 do ranking. Com 1 voto, foi para a **174**, passando 303 repositórios.

Isso mostra o lado ruim da fórmula com poucos votos: com só 2 votos no banco, 1 voto já vale a nota máxima. Quanto mais gente votar, mais a nota se espalha. Se precisar, dá para pôr um piso no divisor (por exemplo, dividir por pelo menos 10). Por enquanto ficou assim, e o peso fica numa tabela na própria planilha, fácil de mudar.

## Rodadas que abrem e fecham

Até aqui, a rodada de teste existia desde a Live 6 e não tinha como fechar. Entraram quatro rotas no admin, todas atrás do Cloudflare Access da Live 8:

- **`GET /api/admin/rodadas`**: a lista, com candidatos e votos de cada uma.
- **`POST /api/admin/rodadas`**: cria uma rodada, sempre fechada, com os candidatos validados (repositório no formato dono/nome, link só do GitHub, sem repetidos).
- **`POST /api/admin/rodadas/<id>/abrir`**: abre, e responde 409 se outra já estiver aberta.
- **`POST /api/admin/rodadas/<id>/fechar`**: fecha e devolve o placar final e os vencedores (no empate, todos).

Fechar é **idempotente**: fechar de novo uma rodada fechada devolve exatamente a mesma resposta, e um teste confere isso. Clique duplo no botão não muda o resultado.

Uma escolha no meio do plano: a rodada nasce fechada, então `aberta = 0` não diferencia "preparada, esperando a vez" de "encerrada". Sem isso, a `/votacao` poderia mostrar como "última rodada" uma rodada vazia que nunca abriu. A sétima migração resolve com uma coluna de data:

```sql
-- fechada_em: quando a rodada foi encerrada. Rodada nova nasce fechada (aberta = 0)
-- e com fechada_em NULL: "preparada", ainda não abriu.
ALTER TABLE rodadas ADD COLUMN fechada_em INTEGER;

-- resumo: o texto do cartão, escrito ao aprovar. Sem rodada aberta, a sugestão fica
-- aprovada e o candidato só entra quando a próxima rodada abrir, com este resumo.
ALTER TABLE sugestoes ADD COLUMN resumo TEXT;
```

A segunda coluna resolve outro problema: na Live 8, aprovar uma sugestão sem rodada aberta dava 409. Agora a sugestão fica aprovada e guardada, e, quando a próxima rodada abrir, todas as aprovadas que esperam entram nela, na mesma transação que abre a rodada. Sem fila, sem tabela nova.

Com a rodada fechada, a `/votacao` mostra o placar final com selo nos vencedores e o aviso de quando abre a próxima. E o `/admin` ganhou a seção "Rodadas", com o botão "Fechar rodada" e uma confirmação antes.

De quebra, um bug antigo: o título do placar na `/votacao` (desde a Live 6) e o contador da fila no `/admin` (desde a Live 8) nunca tinham aparecido. As duas páginas procuravam um elemento `[data-topo]` sem dizer em qual parte da página, e o cabeçalho do site também tem um. Achava o do cabeçalho primeiro. A busca agora começa na própria página: `.votacao [data-topo]`.

## O deploy que apagava o porteiro

No meio da live, o `/admin` parou de funcionar depois de um deploy. E não era a primeira vez.

O `wrangler.jsonc` tinha as duas configurações do Access como variáveis vazias, só para documentar que existiam. Só que, a cada deploy, o Wrangler troca as variáveis do painel pelas do arquivo. Eu colocava os valores no painel, o próximo deploy apagava, e o `/admin` voltava a responder 503.

O conserto foi transformar as duas em **segredos**. O valor de um segredo fica só na Cloudflare, e o deploy não mexe nele. No arquivo, fica só a lista dos nomes que precisam existir:

```jsonc
"secrets": {
  "required": ["ACCESS_AUD", "ACCESS_EQUIPE", "TURNSTILE_SECRET", "EMAIL_PEPPER", "RESEND_API_KEY", "GITHUB_TOKEN"]
}
```

E isso ainda trouxe uma proteção a mais: se algum desses segredos faltar no ar, o deploy falha dizendo qual é, em vez de subir um site quebrado.

## Os prompts que eu usei

Os quatro pedidos eu levei prontos no roteiro e colei no Claude Code. Entre um e outro, eu conferia o resultado e pedia o commit. O conserto do deploy eu pedi na hora, com uma captura do painel.

**1. Exportar os votos:**

```text
Leia a issue #23 (gh issue view 23), as migrações em migrations/ e scripts/exportar-catalogo.mjs (para seguir o estilo).
Crie scripts/exportar-votos.mjs, que exporta o placar de todas as rodadas do D1 usando o wrangler, sem rota nova na API:
- roda npx wrangler d1 execute eddwan-votos --json --command "..." com --local por padrão e --remote quando eu passar --remote;
- a consulta junta rodadas, repositorios e votos: para cada rodada (id, titulo, aberta) a lista de candidatos (repo, nome, url)
  com o número de votos, incluindo os candidatos com 0 votos (LEFT JOIN + COUNT), em ordem de votos e depois de repo;
- NUNCA seleciona usuario_id nem nada de usuarios: só contagens;
- grava JSON em --saida (padrão: votos-exportados.json na raiz) com { exportado_em (ISO), origem: "local"|"remoto", rodadas: [...] };
- o repo sai em minúsculas no formato dono/nome, igual ao resto do banco; ponha votos-exportados.json no .gitignore;
- não imprime nada da saída do wrangler além de erros; no fim, uma linha por rodada: "Rodada 1 (aberta): 13 candidatos, 2 votos".
Me mostre a consulta SQL antes de escrever. Depois rode no local e me mostre o JSON.
```

**2. A coluna na planilha:**

```text
Crie scripts/planilha_votos.py, que leva os votos da votação do eddwan.com para repositorios-para-videos.xlsx (aba Ranking completo):
- lê dados/votos-comunidade.json (gerado pelo exportar-votos.mjs do site: rodadas -> candidatos com repo dono/nome e votos);
- casa cada repo com a linha pela coluna Link (github.com/dono/nome), comparando dono/nome em minúsculas, sem barra no fim nem .git;
- escreve na coluna W, cabeçalho "Votos da comunidade" (cria se não existir), a soma dos votos do repo em todas as rodadas;
  quem não tem voto fica vazio; apaga e reescreve a coluna inteira a cada rodada do script (é cópia do banco, não se edita à mão);
- candidatos que NÃO existem na planilha entram no fim como lote novo (Repositório, Link, Status vazio), um por linha,
  e aparecem na saída como "novo: dono/nome" para eu completar notas e tags depois;
- --simular mostra o que mudaria sem gravar;
- a saída mostra só repositório, votos e "novo"/"atualizado": NUNCA imprime as colunas Alertas nem Observação;
- usa openpyxl preservando as fórmulas e a formatação das outras abas (não abrir com data_only).
Me mostre o plano antes de escrever. Rode com --simular, depois de verdade.
```

**3. O peso no ranking:**

```text
Em scripts/reclassificar.py, adicione o critério Comunidade, que vem da coluna "Votos da comunidade" do Ranking completo:
- nota 1 para quem não tem voto; para quem tem, 1 + 4 * votos / (maior número de votos), arredondada a 2 casas;
- PESOS passa a ser Apelo 0.18, Utilidade 0.18, Popularidade 0.13, Atividade 0.14, Visual 0.14, Documentação 0.09,
  Maturidade 0.04, Comunidade 0.10 (confira que soma 1); a coluna Comunidade entra no Ranking v2 junto das outras notas
  e na fórmula da Nota v2, e o peso vai para a tabela de pesos (AC/AD) como os outros, editável na aba;
- não mexa nas regras de quem fica fora (publicados e itens de risco).
Antes de rodar, me diga a posição atual do boringmarketer/boring-marketing-skills no Ranking v2 (só posição, nome e nota).
Depois rode o reclassificar e me mostre a posição nova e quem ele passou. Na saída, nada das colunas Alertas e Observação.
```

**4. As rodadas:**

```text
No worker/index.ts, junto das rotas /api/admin/* (que já passam pelo verificarAccess), crie a gestão de rodadas:
- GET /api/admin/rodadas: todas as rodadas com id, titulo, aberta, total de candidatos e de votos;
- POST /api/admin/rodadas/<id>/fechar: aberta = 0 e devolve o placar final e o vencedor (empate: todos);
  fechar uma rodada já fechada responde a mesma coisa (idempotente);
- POST /api/admin/rodadas { titulo, candidatos: [{repo, nome, url, resumo}] }: cria a rodada FECHADA, com os candidatos
  validados (repo dono/nome em minúsculas, url do github.com, sem duplicados), num DB.batch;
- POST /api/admin/rodadas/<id>/abrir: abre, e responde 409 se já houver outra aberta;
- aprovar sugestão sem rodada aberta: a sugestão fica aprovada e entra como candidata quando a próxima rodada abrir
  (veja como o aprovar faz hoje e me proponha o jeito mais simples).
Em /votacao, sem rodada aberta, mostre o placar final da última rodada fechada e "A próxima rodada abre na quarta, 02/12, às 20h".
Em /admin, uma seção "Rodadas" com a lista e o botão "Fechar rodada", com confirmação.
Testes no mesmo estilo do admin.test.ts (com o token assinado de teste). Me mostre o plano antes de escrever.
```

O que funcionou bem nesses pedidos:

- **Dizer o que nunca pode sair.** "NUNCA seleciona usuario_id" e "NUNCA imprime as colunas Alertas nem Observação" valem mais que qualquer revisão depois: o que não é lido não vaza na tela.
- **Pedir um número antes e depois.** "Me diga a posição atual" antes de rodar o ranking deixou a mudança visível (477 → 174), em vez de um "rodou sem erro".
- **Deixar a decisão difícil com o Claude Code, mas pedir a proposta antes.** "Me proponha o jeito mais simples" para a sugestão aprovada sem rodada aberta trouxe a ideia das duas colunas, e eu aprovei antes de virar código.
- **Ter um modo de ensaio.** O `--simular` deixou ver o que ia mudar na planilha antes de gravar, ao vivo, sem medo.

## Próxima live

A Live 10, a última, é **amanhã, quarta, 02/12, às 20h**: e-mail de reserva, bloqueio de e-mails descartáveis, página de privacidade, uma revisão de segurança e a abertura da votação de verdade, com a rodada 2 ([issue #24](https://github.com/eddwan/website/issues/24)). O mais votado entra na pauta do próximo vídeo. Quer ajudar antes disso? Tem issue aberta esperando por você, de acessibilidade e de testes. Mande um PR para a `develop` (veja o [CONTRIBUTING.md](https://github.com/eddwan/website/blob/main/CONTRIBUTING.md)).

O código foi escrito ao vivo com o Claude Code, com cada passo revisado por mim na tela antes do commit.
