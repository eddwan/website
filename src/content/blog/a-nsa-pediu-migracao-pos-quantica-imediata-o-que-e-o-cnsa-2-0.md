---
titulo: 'A NSA pediu migração pós-quântica imediata: o que é o CNSA 2.0 e como começar na sua rede'
descricao: 'A NSA mandou acelerar a troca para criptografia pós-quântica. Entenda o alerta, os algoritmos do CNSA 2.0 e como testar TLS híbrido hoje.'
data: 2026-12-03
tipo: artigo
tags: [segurança, inteligência artificial, criptografia]
fontes:
  - titulo: 'Bitsight: The post-quantum push, what the NSA advisory means and what it doesn’t'
    url: https://www.bitsight.com/blog/what-the-nsa-post-quantum-pqc-advisory-means-for-security-teams
  - titulo: 'Al Jazeera: Tech giants urge shift to post-quantum encryption after US gov’t warning (03/12/2026)'
    url: https://www.aljazeera.com/economy/2026/12/3/tech-giants-urge-shift-to-post-quantum-encryption-after-us-govt-warning
  - titulo: 'The Record: AI “encryption-breaking” discovery is not a threat, cryptographers say'
    url: https://therecord.media/anthropic-quantum-cryptographic-attack-not-a-threat
  - titulo: 'NIST: FIPS 203 (ML-KEM), 2024'
    url: https://csrc.nist.gov/pubs/fips/203/final
  - titulo: 'NIST: FIPS 204 (ML-DSA), 2024'
    url: https://csrc.nist.gov/pubs/fips/204/final
  - titulo: 'NSA: Commercial National Security Algorithm Suite 2.0 (CNSA 2.0)'
    url: https://media.defense.gov/2022/Sep/07/2003071834/-1/-1/0/CSA_CNSA_2.0_ALGORITHMS_.PDF
---

Em 2 de dezembro de 2026, a Agência de Segurança Nacional dos EUA (NSA) orientou donos, operadores e fornecedores de sistemas de segurança nacional a **"acelerar imediatamente"** a migração para criptografia pós-quântica. O motivo citado foram descobertas recentes de empresas de IA que afetam a segurança de parte da criptografia em uso.

No mesmo dia, Amazon, Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI e Oracle publicaram uma declaração conjunta apoiando a orientação e pedindo que as organizações adotem os padrões pós-quânticos do NIST o quanto antes.

Antes de qualquer conclusão apressada, o ponto mais importante: a própria NSA, junto com a CISA e o Escritório do Diretor Nacional de Cibersegurança, disse em nota conjunta que **não avalia haver uma "ameaça imediata e generalizada"** à criptografia. Ninguém demonstrou em público a quebra prática do RSA-2048 ou de outro algoritmo amplamente usado.

Então por que a pressa? É isso que este artigo explica, junto com o que muda na prática e como você pode começar a testar hoje.

## O contexto: duas semanas agitadas

O alerta é o terceiro capítulo de uma mesma história:

1. **Final de novembro:** circularam boatos de que laboratórios de IA teriam quebrado criptografia de chave pública. Um grupo de 21 criptógrafos criou o CIRG para revisar alegações assim.
2. **01/12:** a Anthropic publicou um ataque teórico, para computador quântico, contra a matemática do ML-KEM e do ML-DSA. O CIRG o classificou como "galáctico": vantajoso no papel, caro demais para rodar.
3. **02/12:** a NSA pediu migração imediata, e as oito empresas apoiaram.

A leitura que os especialistas fazem é consistente: **não há quebra prática hoje**, mas o ritmo de descobertas com apoio de IA aumentou, e migrar criptografia é um processo que leva anos. Começar tarde é o verdadeiro risco.

## Por que migrar antes da quebra

Dois motivos tornam a pressa racional mesmo sem ataque prático.

**Coletar agora, decifrar depois.** Um atacante pode gravar hoje tráfego cifrado (uma VPN, uma conexão TLS, um backup) e guardar. Se no futuro a criptografia daquela sessão for quebrada, por computador quântico ou por um avanço matemático, ele decifra o que guardou. Para dados que precisam continuar secretos por 10 ou 20 anos, como prontuários, contratos e segredos industriais, o risco já existe hoje.

**Migração é lenta.** Criptografia está em todo lugar: certificados, VPNs, APIs, bancos de dados, backups, firmware de equipamentos, cartões, assinatura de código. Trocar tudo envolve fornecedores, testes de compatibilidade e equipamentos que talvez nem suportem algoritmos novos. A própria regra americana dá até 31/12/2030 para tirar de uso equipamentos de segurança nacional que não suportem os algoritmos novos.

## O que é o CNSA 2.0

O CNSA 2.0 (Commercial National Security Algorithm Suite 2.0) é o conjunto de algoritmos que a NSA exige para sistemas de segurança nacional. Ele é mais restrito do que os padrões gerais do NIST, porque usa só os níveis de segurança mais altos:

| Função | Algoritmo no CNSA 2.0 | O que substitui |
|---|---|---|
| Troca de chaves | **ML-KEM-1024** (FIPS 203) | ECDH, Diffie-Hellman, RSA para troca de chaves |
| Assinatura digital | **ML-DSA-87** (FIPS 204) | ECDSA, RSA para assinatura |
| Cifra simétrica | **AES-256** | AES-128 |
| Hash | **SHA-384 ou SHA-512** | SHA-256 |

Repare em um detalhe didático: a parte simétrica (AES e SHA) não precisa de algoritmo novo. Computadores quânticos enfraquecem esses algoritmos, mas dobrar o tamanho da chave resolve. O problema grave está na criptografia de **chave pública** (RSA e curvas elípticas), que o algoritmo de Shor quebraria num computador quântico grande. É ela que está sendo substituída.

Onde o pós-quântico ainda não está disponível, a NSA aceita provisoriamente curvas P-384, RSA e Diffie-Hellman com 3072 bits ou mais, e reconhece a **troca de chaves híbrida**.

## Troca de chaves híbrida, a ponte da migração

A troca híbrida combina um algoritmo clássico com um pós-quântico na mesma negociação. A chave de sessão depende dos dois. Assim, a conexão só fica exposta se **os dois** forem quebrados.

No TLS 1.3, o grupo híbrido mais usado hoje é o **X25519MLKEM768**: a curva X25519, clássica, mais o ML-KEM-768. Navegadores modernos e grandes provedores, como a Cloudflare, já negociam esse grupo por padrão.

É também o que o CIRG recomendou depois do anúncio de 01/12: combinar esquemas com bases matemáticas diferentes, para que uma única descoberta não comprometa tudo.

## Teste hoje: seu servidor fala pós-quântico?

Com o OpenSSL 3.5 ou mais novo, você pode forçar o grupo híbrido e ver se o servidor aceita:

```bash
openssl version
openssl s_client -connect exemplo.com.br:443 -groups X25519MLKEM768 </dev/null 2>/dev/null | grep -i "group"
```

Se o servidor suportar, a saída mostra o grupo negociado, algo como:

```text
Negotiated TLS1.3 group: X25519MLKEM768
```

Se a conexão falhar ou cair num grupo clássico, o servidor ainda não oferece troca pós-quântica. Confira a sintaxe e o texto exato da saída na documentação da sua versão do OpenSSL, porque eles variam entre versões.

No Wireshark, capture o handshake de uma conexão HTTPS feita pelo navegador e abra o **Client Hello**. Na extensão `supported_groups` e na `key_share`, você vai ver o grupo híbrido sendo oferecido, com uma chave pública bem maior que a da X25519 pura. É um ótimo exercício para ver a migração acontecendo na prática.

## O que fazer na sua empresa (mesmo sem ser obrigado)

A orientação da NSA obriga o governo americano e seus sistemas, não empresas privadas no Brasil. Mas a pressão chega por fornecedores, clientes grandes e auditorias. Um roteiro realista:

1. **Inventário criptográfico.** Liste onde a empresa usa criptografia: certificados TLS, VPNs, SSH, APIs, bancos, backups, assinatura de código, equipamentos de rede. O nome técnico do resultado é CBOM (cryptographic bill of materials).
2. **Priorize pelo tempo de vida do dado.** O que precisa ficar secreto por muitos anos vem primeiro. Sistemas expostos à internet também.
3. **Ative o que já existe.** TLS 1.3 com troca híbrida onde o seu servidor, balanceador ou CDN já suporta. Muitas vezes é só configuração.
4. **Pergunte aos fornecedores.** Quando a nuvem, a VPN, o firewall e o banco terão pós-quântico? Coloque a data em contrato.
5. **Agilidade criptográfica.** Projete sistemas que troquem de algoritmo por configuração, sem reescrever código. É a lição mais duradoura de toda essa história.

Um cuidado: certificados públicos pós-quânticos (ML-DSA em certificados de sites) ainda não estão disponíveis nas autoridades certificadoras públicas. Para assinatura, por enquanto, o caminho é usar PKI privada e assinatura de código internas.

## Fechamento

O alerta da NSA não diz que a criptografia caiu. Diz que esperar ficou caro. O tempo entre "descoberta teórica" e "problema prático" é imprevisível, e a migração é lenta. Por isso a recomendação de todos os lados, governo, empresas e criptógrafos independentes, é a mesma: começar agora, com inventário, troca híbrida e agilidade.

Criptografia não se troca no dia da emergência. Se troca antes.

*Transparência: este artigo foi preparado com apoio do Claude, da Anthropic, uma das empresas signatárias da declaração e autora de uma das pesquisas citadas.*
