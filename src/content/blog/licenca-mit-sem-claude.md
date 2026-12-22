---
titulo: 'A licença MIT que vale para todo mundo, menos para uma empresa'
descricao: 'Em três dias, uma licença que tira da Anthropic qualquer direito sobre o código passou de 21 mil estrelas no GitHub. O que ela diz, por que surgiu e o que muda para quem programa com IA.'
data: 2026-12-22
tipo: artigo
tags: [inteligência artificial, open source, claude code]
fontes:
  - titulo: 'Anthropic, "Expanding our safeguards on AI research" (18/12/2026)'
    url: https://www.anthropic.com/news/expanding-safeguards-ai-research
  - titulo: 'Repositório e texto da licença MITNC-1.0'
    url: https://github.com/the-shop/mitnc
  - titulo: 'Discussão no Hacker News (19/12/2026)'
    url: https://news.ycombinator.com/item?id=50966598
  - titulo: 'Open Source Initiative, The Open Source Definition'
    url: https://opensource.org/osd
  - titulo: 'Diretiva (UE) 2019/790, artigo 4'
    url: https://eur-lex.europa.eu/eli/dir/2019/790/oj
---

Na sexta, 19 de dezembro, apareceu no GitHub um repositório com dois arquivos: um README e uma licença. Três dias depois ele tinha mais de 21 mil estrelas, passou de 2 mil pontos no Hacker News e virou o assunto da semana entre quem mantém projeto aberto.

O nome é direto: **MIT + NO CLAUDE**, ou MITNC-1.0. É a licença MIT que todo mundo conhece, com uma exceção escrita com nome e sobrenome: a Anthropic, a empresa que faz o Claude.

Eu uso licença MIT em quase tudo que publico. Por isso fui ler o texto inteiro, e não só as manchetes.

## O que provocou isso

Um dia antes, em 18 de dezembro, a Anthropic publicou um post assinado pelo cofundador Sam McCandlish com três anúncios:

1. **A partir do próximo modelo Opus, o Claude vai bloquear pesquisa sobre pré-treino de modelos de linguagem.** Entram no bloqueio dados de pré-treino, tokenizadores, arquiteturas, otimizadores e escala, em qualquer tamanho de modelo.
2. **Desde o Fable 5.2, os modelos públicos são treinados para evoluir mais devagar em pesquisa de IA.** A ideia declarada é não deixar que passem muito do nível do Opus 5.5 nessa área.
3. **Os modelos internos de pesquisa da própria Anthropic não têm esses limites.**

A empresa explica o motivo. Melhorias de algoritmo que reduzem o custo de treinar um modelo são ideias: se espalham por paper, vazamento ou troca de emprego, e não dá para recolher depois. O post cita três riscos: modelos perigosos sem trava se espalhando, o progresso fugir do controle humano e a China alcançar os laboratórios americanos. A Anthropic diz que o bloqueio vai aparecer para o usuário, que o trabalho bloqueado cai para um modelo anterior e que "esperamos que essa abordagem seja impopular".

Ela acertou nessa parte. O ponto que mais irritou a comunidade foi o terceiro: o público perde a capacidade, a empresa mantém. A própria Anthropic reconhece no post que "as pessoas podem objetar, com razão, que estamos guardando uma capacidade para nós".

## O que a licença diz

O raciocínio do README é curto: quem publica código, pesquisa e benchmark de graça não deveria doar esse trabalho a um laboratório que restringe a pesquisa pública enquanto mantém a sua sem restrição.

Na prática, o texto faz quatro coisas:

- **Mantém tudo do MIT** para qualquer pessoa ou empresa: usar, copiar, modificar, distribuir, vender.
- **Nega qualquer direito a uma "Parte Excluída"**: a Anthropic, as empresas que ela controla, quem age em nome dela e os sistemas dela, citando pelo nome Claude, Claude Code, ClaudeBot e os outros robôs de coleta.
- **Proíbe repassar.** Quem recebe o código não pode entregá-lo conscientemente à Anthropic, e qualquer derivado (pesos treinados, datasets, benchmarks) carrega a mesma exclusão.
- **Faz a reserva de mineração de dados** prevista na diretiva europeia de direitos autorais (artigo 4(3) da Diretiva 2019/790), o mecanismo que na Europa permite ao autor dizer "não treine com isto".

## O que ela não é

**Não é open source.** Quem diz isso é o próprio README: a Definição de Open Source da OSI proíbe discriminar pessoas ou grupos (item 5), e uma licença que exclui uma empresa pelo nome não passa nesse teste. A MITNC se apresenta como "source-available", e o GitHub a mostra como licença personalizada. O identificador SPDX é `LicenseRef-MITNC-1.0`, não `MIT`.

Isso tem consequência prática. Empresa com política de só aceitar dependência com licença aprovada pela OSI vai barrar o pacote na ferramenta de compliance, mesmo sem ter nada a ver com a Anthropic.

**Não foi testada na Justiça.** O próprio repositório avisa que não é aconselhamento jurídico. Ninguém sabe ainda como um tribunal americano, europeu ou brasileiro leria uma exclusão desse tipo.

## A dúvida de quem programa com o Claude

Aqui está a parte que interessa a muita gente que me lê, inclusive a mim, que uso agentes de IA todos os dias.

Se eu abrir um projeto com MITNC no Claude Code para corrigir um bug, estou violando a licença?

O texto não fecha essa porta com clareza. De um lado, a seção 2(c) diz que nada impede um usuário independente de usar a obra "com as ferramentas que escolher" para fins que não sejam da Anthropic. De outro, o Claude Code está na lista nominal de sistemas excluídos, a licença proíbe "fornecer conscientemente" a obra à Anthropic, e mandar o código para a API de um modelo é, no mínimo, discutível nesse ponto. No Hacker News há gente afirmando com toda a certeza que não pode, e gente afirmando com toda a certeza que pode. As duas leituras cabem no texto.

Se você mantém um projeto e quer que colaboradores possam usar qualquer assistente de IA, essa ambiguidade é um custo real. Se você contribui com um projeto MITNC, vale perguntar ao mantenedor antes.

## O que eu faria no seu lugar

**Se você mantém um projeto:**

1. Trocar a licença só vale para o que você publicar daqui para frente. As versões que já saíram em MIT continuam em MIT para quem as recebeu.
2. Só dá para relicenciar o que é seu. Código de terceiros e contribuições de outras pessoas seguem com a licença original, a não ser que os autores concordem.
3. Se o seu objetivo é só não alimentar treino, o `robots.txt` no seu próprio site e na sua documentação resolve parte disso, para qualquer empresa, sem mexer na licença. Ele não vale para o que está hospedado no GitHub.
4. Pese o custo de deixar de ser open source: menos empresas vão poder usar o seu projeto.

**Se você usa projetos de terceiros:**

1. Rode a ferramenta de licenças da sua pipeline e procure `LicenseRef-MITNC-1.0` nas dependências.
2. Se aparecer, leve para quem cuida de compliance antes de decidir sozinho.

## Minha leitura

Acho que a MITNC funciona melhor como protesto do que como escudo. Ela é muito mais eficiente em mandar um recado do que em impedir alguma coisa: o código continua público, a aplicação depende de um processo que ninguém sabe como termina, e o efeito colateral cai sobre quem só queria usar a biblioteca.

Também acho que ela erra o alvo em um ponto. Quem mais sente a ambiguidade não é a Anthropic, que tem advogados e outros dados para treinar. É o desenvolvedor que só queria corrigir um bug com o assistente que escolheu e agora precisa perguntar ao mantenedor se pode.

Mas o recado é legítimo e merece ser ouvido. A discussão de fundo não é sobre uma licença, é sobre quem decide o que a IA pública pode fazer enquanto os laboratórios guardam versões sem limite para si. Isso vale para qualquer empresa do setor. Se a comunidade quer cobrar, a cobrança que funciona é por transparência que dá para medir: o que cada modelo bloqueia, como avisa o usuário e quem decide a regra.

Nos meus projetos, antes de trocar de licença, eu pesaria o que se perde ao deixar de ser open source. Para a maioria, acho que o custo é maior do que o efeito.

E você, mudaria a licença dos seus projetos?

*Transparência: o tema envolve a Anthropic e o Claude, e este texto foi preparado com apoio do Claude.*
