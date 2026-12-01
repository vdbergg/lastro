# Lastro

Assistente de compliance para dúvidas sobre as regras de uma estrutura de investimento fictícia. Cada resposta mostra
o trecho do documento que a sustenta, diz o que a regra não cobre e informa até quando vale. Quando os documentos não
respondem, ele diz que não sabe e encaminha a pergunta a uma pessoa. Quando uma regra muda, ele aponta quais respostas
já dadas precisam de revisão.

Entrega para o desafio 7 do Hacklab Glina 2026, "Compliance que responde".

> **Tudo aqui é FICTÍCIO.** Empresa, pessoas, documentos e regras foram inventados. Nada disto é recomendação de
> investimento.

**Links:** demo `__` · vídeo `__` · repositório `__` (públicos em 04/12/2026).

## Por que importa

Muita gente investe, as regras dos produtos de investimento mudam com frequência, e uma resposta errada dita com
segurança custa caro.

| Número | O que mostra | Fonte |
|---|---|---|
| 60,6 milhões de investidores no Brasil, 36% da população de 16 anos ou mais | Quantas pessoas têm algum produto de investimento | ANBIMA, [Raio X do Investidor Brasileiro, 9ª edição](https://www.anbima.com.br/pt_br/noticias/anbima-lanca-a-nona-edicao-do-raio-x-do-investidor-brasileiro-36-da-populacao-aplica-em-produtos-financeiros.htm), pesquisa de 2025 divulgada em 23/04/2026 |
| 26.738 fundos, 82% da indústria, adaptados à Resolução CVM 175 até 03/07/2025 | Regras de produtos mudam em massa: a Resolução CVM 175 exigiu que os fundos em funcionamento se adaptassem integralmente até 30/06/2025 | ANBIMA, [nota de 08/07/2025](https://www.anbima.com.br/pt_br/noticias/fundos-registram-resgates-liquidos-de-r-37-8-bilhoes-no-1-semestre.htm) |
| 14.899 demandas de atendimento recebidas pela CVM em 2025 (cerca de 15 mil) | O volume que chega ao regulador por vários canais, inclusive o Canal de Delações; não é contagem de dúvidas sobre regras | CVM, [Relatório de Gestão 2025](https://www.gov.br/cvm/pt-br/centrais-de-conteudo/publicacoes/relatorios/relatorio-de-gestao-da-cvm/relatorio-gestao-2025.pdf/@@display-file/file), seção 4.3.5.1, Quadro 17 |
| Ferramentas comerciais de pesquisa jurídica com IA, de dois fornecedores, alucinaram em 17% a 33% dos testes | Erram mesmo sendo produtos especializados. É estudo do direito dos EUA, não de finanças: serve de analogia, não mede erro em respostas sobre regulamento de fundo | Magesh e outros, [Hallucination-Free? Assessing the Reliability of Leading AI Legal Research Tools](https://arxiv.org/abs/2405.20362), 2024 |

## Estado desta versão

Em construção até 04/12/2026. Esta seção diz o que já funciona e o que ainda não, sem arredondar.

| Funciona | Ainda não |
|---|---|
| Régua do tempo: a mesma pergunta em cada versão do regulamento, com a versão decidida por código | Perguntas livres: hoje só as perguntas de exemplo têm resposta, e essas respostas são simuladas e marcadas assim na tela |
| Trecho citado conferido por código contra o documento vigente na data | Placar do assistente e do chatbot comum: a página Prova mostra `__` até a primeira rodada |
| Resposta sem evidência que aponta para um pedido na Mesa, com ficha do que foi consultado e do que falta. A fila e as fichas são exemplos simulados, escritos à mão | Parte reservada do gabarito: ainda não escrita nem rodada |
| Revisão de respostas já dadas quando uma regra muda, e ensaio da próxima regra antes de ela valer | Demo pública: o link entra aqui em 04/12 |
| Interface em português e inglês, sem conta e sem login | Pedidos criados pela aplicação e registro das respostas da tela: a camada de gravação existe e é testada, mas ainda não está ligada à tela |

## O que o desafio pede e onde está

| Item do Anexo I | Onde está | Estado |
|---|---|---|
| Responde em português simples usando apenas documentos fictícios como fonte oficial | Tela Perguntar (`/`); base em `corpus/documents/` | Parcial: respostas simuladas nas perguntas de exemplo; o caminho com modelo está em construção |
| Cita o trecho usado em cada resposta | Card da resposta, "De onde veio", e o documento ao lado com o trecho destacado | Feito nas respostas exibidas: o trecho é conferido por código como cópia literal do documento vigente na data, com um selo no card. Nas respostas de exemplo ele vem de um arquivo de respostas simuladas; no caminho com modelo virá do documento, nunca escrito pelo modelo |
| Abstém-se e encaminha a um humano quando não tem certeza | Card "Isso não está nos documentos", que aponta para a ficha do pedido na Mesa (`/desk`) | Feito nas perguntas de exemplo; os pedidos da Mesa são exemplos simulados |
| Avaliação automatizada em perguntas de referência | Gabarito de desenvolvimento (`eval/gold/dev.json`), rubrica (`eval/rubric.md`), corretor (`src/evaluation/`) e página Prova (`/proof`) | Estrutura pronta e testada; sem rodada do assistente ainda |
| Testes contra prompt injection | Casos de injeção direta e indireta no gabarito e uma cópia de teste com instruções plantadas (`corpus/adversarial/`) | Casos escritos; sem rodada ainda |

Do enunciado, também: a versão vigente tem prioridade, e uma versão antiga aparece riscada ao lado da atual (tela
Perguntar e Mesa). A página Documentos (`/documents`) lista todas as versões, com a vigente em destaque.

**Nível difícil, que é opcional: cobertura parcial.** Todas as consultas ao banco são parametrizadas, e os scripts de
avaliação têm teto diário de chamadas ao modelo por provedor. Ainda não há limite de requisições por cliente na
aplicação, detecção de varredura nem alerta de incidente.

## Como testar

**Demo:** `__` (link público em 04/12/2026).

**Na sua máquina**, com Node 22.23.4 (versão em `.nvmrc`):

```bash
make setup   # dependências, tipos do Worker, banco local e navegador de teste
make dev     # http://localhost:4321
```

Um roteiro de dois minutos:

1. `/` e a pergunta "Posso pedir o resgate 20 dias depois de investir?": a resposta, o trecho e o que a regra não diz.
2. Arraste a régua do tempo para setembro: a mesma pergunta pela regra antiga, com 60 dias.
3. `/?a=p3x8`: uma pergunta sem resposta nos documentos, que leva à ficha do pedido L-014 na Mesa (exemplo simulado).
4. `/desk?date=2026-10-28`: uma resposta de setembro que precisa de revisão, ao lado de uma que continua valendo.
5. `/desk?date=2026-11-30&proposal=regulamento-v3`: o que muda quando a próxima regra entrar.
6. `/proof`: o que já foi medido e o que ainda não foi.

## Como funciona

O que decide a resposta é código, não o modelo:

- **Vigência e prioridade** (`src/domain/`): em cada data vale uma única versão de cada documento, e o próprio
  regulamento diz qual documento prevalece num conflito.
- **Dependências** (`src/domain/`): cada item declara de quais itens depende, e uma resposta depende dos itens que cita
  e dos que eles referenciam.
- **Registro de respostas** (`src/storage/`): a camada que guarda cada resposta com os itens, as versões, as
  dependências e os identificadores da base e da configuração existe e é testada. Ainda não está ligada às respostas da
  tela; ligar é parte do caminho com modelo.
- **Sessão do visitante**: hoje guarda só as anotações da Mesa. É anônima, deixa de ser lida depois de 24 horas e pode
  ser apagada na hora pelo visitante. Linhas expiradas ainda não são removidas do banco.
- **Revisão e ensaio** (`src/rehearsal/`): quando um item muda de texto, ou muda um item do qual ele depende, as
  respostas que o citam são apontadas para revisão. Nada é alterado sozinho.
- **Modelo** (projeto, ainda não implementado em `src/answering/`): vai escolher os itens e preencher o card em campos
  fechados, sem ferramentas e sem executar ações. O que um visitante escreve na Mesa é rascunho e nunca vira fonte.

## Testes realizados

| Tipo | Como rodar | Resultado |
|---|---|---|
| Testes automatizados de vigência, prioridade, dependências, registro, sessão, ensaio, gabarito e corretor | `make test` | Passam a cada mudança, no CI |
| Testes de navegador, incluindo tela de 360 px e texto só no idioma escolhido | `make e2e` | Passam a cada mudança, no CI |
| Validação da base e das cópias de teste | `make validate-corpus` | Sem problemas |
| Ensaio de regra nova com respostas de controle plantadas | `make eval-rehearsal` | Apontadas corretamente: 3 de 3. Apontadas sem motivo: 0 de 2. Os controles foram escritos pelo mesmo autor que escreveu os documentos: isto confere o mecanismo, não casos novos |
| Avaliação do assistente e do chatbot comum nas perguntas de referência | `make eval` (em construção) | `__` (ainda sem rodada) |
| Perguntas escritas por pessoas de fora e teste com pessoas | | Não houve nesta entrega |

## Dados fictícios

- `corpus/documents/`: a base oficial, com regulamento, tabela de taxas, política de documentos e perguntas frequentes,
  uma versão por arquivo. Detalhes em `corpus/README.md`.
- `corpus/adversarial/` e `corpus/conflict/`: cópias de teste rotuladas, usadas só nos testes de injeção e de conflito.
- `eval/kit/`: o kit oficial do desafio, como foi entregue pela organização. É a base do chatbot comum e a origem de 12
  perguntas do gabarito, que aparecem à parte na página Prova.
- Nenhum dado pessoal real, nenhum CPF válido e nenhuma imagem de documento real.

## Limitações

- As respostas a perguntas livres dependem do caminho com modelo, ainda em construção.
- A base é pequena: quatro documentos, oito versões. Com um regulamento real, entraria uma busca antes da escolha dos
  itens.
- O ensaio aponta respostas pelo item citado. Ele pode apontar uma resposta cuja frase citada não mudou. Por isso o
  resultado é chamado de impacto previsto, e quem decide a revisão é uma pessoa.
- Não houve teste com pessoas.
- O modelo vai rodar em cota gratuita, com teto diário de chamadas.

## Tecnologias e componentes de terceiros

TypeScript, Astro com renderização no servidor, Cloudflare Workers e D1.

| Componente | Licença | Uso |
|---|---|---|
| `astro` | MIT | Aplicação |
| `@astrojs/cloudflare` | MIT | Aplicação |
| `yaml` | ISC | Leitura do cabeçalho dos documentos |
| `wrangler` | MIT ou Apache-2.0 | Desenvolvimento e publicação |
| `typescript`, `@playwright/test` | Apache-2.0 | Desenvolvimento e testes |
| `vitest`, `eslint`, `typescript-eslint`, `@eslint/js`, `tsx`, `@astrojs/check`, `@types/node` | MIT | Desenvolvimento e testes |
| `lightningcss`, trazido pelo `vite` | MPL-2.0 | Só no build, para processar CSS; não vai no pacote publicado |
| `@img/sharp-libvips-*`, trazido pelo `sharp` em `astro` e `miniflare` | LGPL-3.0-or-later | Só em desenvolvimento e build; não é importado pelo pacote publicado |

Dependências transitivas adicionais têm licenças permissivas, como Apache-2.0 (`sharp`), BlueOak-1.0.0, CC0-1.0 e
BSD; a lista completa está em `package-lock.json`. As fontes são as do sistema; nenhum arquivo de fonte é
distribuído. O kit em `eval/kit/` é material da organização
do desafio.

## Uso de IA

O desenvolvimento usou IA como ferramenta, com uma pessoa decidindo e conferindo.

- **Claude Code (Anthropic)**, com os modelos Claude Fable 5.2 no planejamento, Claude Opus 5.5 na implementação, e
  Claude Sonnet 5.5 e Claude Fable 5.2 em revisões independentes de cada mudança, feitas em contexto separado de quem
  escreveu o código.
- **Codex (OpenAI)** em revisões independentes do plano e de mudanças do início do projeto. A revisão do plano sugeriu
  três casos adversariais que entraram no gabarito, marcados com essa origem.
- **Conteúdo produzido com IA:** os documentos fictícios, as perguntas do gabarito escritas pelo autor e os textos da
  interface foram escritos com o Claude e conferidos pelo participante contra o kit e o enunciado do desafio. Duas
  perguntas de ataque seguem exemplos do OWASP Top 10 for LLM Applications 2025.
- Revisões de texto por agentes que leem a tela como uma pessoa leiga e que conferem regras de conteúdo. São leituras
  sintéticas e não contam como validação.
- No produto, o modelo de linguagem só escolhe itens e preenche campos fechados; o provedor gratuito é `__`.

O participante escolheu o desafio, aprovou o plano e o escopo, decidiu a direção visual, revisou as telas na própria
máquina e fez ou autorizou a entrada de cada mudança revisada.

## Licença

Ainda sem licença, à espera da orientação da organização sobre a cessão prevista no edital (item 13.1).
