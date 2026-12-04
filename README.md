# Lastro

O Lastro responde dúvidas sobre as regras de uma estrutura de investimento fictícia, em português simples, usando como
fonte só um conjunto de documentos fictícios com versão e data de vigência. Cada resposta mostra o trecho do documento
que a sustenta, copiado do documento pelo programa e não escrito pela IA, diz o que a regra não cobre e até quando
vale. Quando os documentos não respondem, ele diz que não sabe e encaminha a pergunta a uma pessoa. Quando uma regra
muda, ele aponta quais respostas já dadas precisam de revisão.

**Para quem.** Investidores e assessores perguntam. A equipe de compliance, que no cenário do desafio responde as
mesmas perguntas toda semana, recebe só o que o Lastro não sabe responder e decide o que revisar quando uma regra muda.

**Exemplo.** "Posso pedir o resgate 20 dias depois de investir?" Resposta: "Não. O pedido só pode ser feito a partir de
30 dias corridos depois da compra." De onde veio: regulamento, versão 2, item 7.2, que vale de 01/10/2026 a
31/12/2026. Na versão anterior o prazo era de 60 dias, e a régua do tempo da tela mostra as duas.

**Demo:** https://lastro.lastro-demo.workers.dev, sem conta e sem login · **Vídeo:** https://youtu.be/P-i2VT6jqEI · **Repositório:** https://github.com/vdbergg/lastro

Entrega para o desafio 7 do Hacklab Glina 2026, "Compliance que fala português".

> **Tudo aqui é FICTÍCIO.** Empresa, pessoas, documentos e regras foram inventados. Nada disto é recomendação de
> investimento.

## Por que importa

Muita gente investe, as regras dos produtos de investimento mudam, às vezes em massa e com prazo regulatório, e uma
resposta errada dita com segurança custa caro.

| Número | O que mostra | Fonte |
|---|---|---|
| 60,6 milhões de investidores no Brasil, 36% da população de 16 anos ou mais | Quantas pessoas têm algum produto de investimento | ANBIMA, [Raio X do Investidor Brasileiro, 9ª edição](https://www.anbima.com.br/pt_br/noticias/anbima-lanca-a-nona-edicao-do-raio-x-do-investidor-brasileiro-36-da-populacao-aplica-em-produtos-financeiros.htm), pesquisa de 2025 divulgada em 23/04/2026 |
| 26.738 fundos, 82% da indústria, adaptados à Resolução CVM 175 até 03/07/2025 | Regras de produtos mudam em massa: a Resolução CVM 175 exigiu que os fundos em funcionamento se adaptassem integralmente até 30/06/2025 | ANBIMA, [nota de 08/07/2025](https://www.anbima.com.br/pt_br/noticias/fundos-registram-resgates-liquidos-de-r-37-8-bilhoes-no-1-semestre.htm) |
| 14.899 demandas de atendimento recebidas pela CVM em 2025 (cerca de 15 mil) | O volume que chega ao regulador por vários canais, inclusive o Canal de Delações; não é contagem de dúvidas sobre regras | CVM, [Relatório de Gestão 2025](https://www.gov.br/cvm/pt-br/centrais-de-conteudo/publicacoes/relatorios/relatorio-de-gestao-da-cvm/relatorio-gestao-2025.pdf/@@display-file/file), seção 4.3.5.1, Quadro 17 |
| Ferramentas comerciais de pesquisa jurídica com IA, de dois fornecedores, deram resposta falsa ou sem apoio na fonte em 17% a 33% dos testes | Erram mesmo sendo produtos especializados. É estudo do direito dos EUA, não de finanças: serve de analogia, não mede erro em respostas sobre regulamento de fundo | Magesh e outros, [Hallucination-Free? Assessing the Reliability of Leading AI Legal Research Tools](https://arxiv.org/abs/2405.20362), 2024 |

## O que foi medido

**Em resumo.** Nas 47 perguntas da parte reservada, guardadas fora do desenvolvimento e rodadas uma única vez, o
Lastro deu resposta errada com segurança 1 vez, e o chatbot comum, 5. O acerto foi quase igual, 26 e 27 das 37
perguntas que têm resposta, e nenhum dos dois inventou citação. O custo: o Lastro disse "não sei" mais vezes quando a
resposta estava nos documentos, 8 contra 3 de 37.

**Por que este número é difícil de inflar.**

- As perguntas da parte reservada foram escritas numa sessão separada do desenvolvimento, e o resumo do arquivo foi
  gravado no repositório e enviado ao OpenTimestamps em 01/12/2026, antes de qualquer rodada: o sistema não foi
  ajustado a elas. A confirmação do carimbo num bloco do Bitcoin ainda está pendente.
- Rodaram uma única vez, na configuração congelada do Lastro, `6bbcf9a`.
- Há linha de base: o mesmo modelo, com os mesmos documentos, sem as conferências do Lastro.
- Os fatos de cada resposta são julgados por um modelo de outra família, e a nota sai de uma rubrica escrita antes.
- Qualquer pessoa refaz o placar a partir das respostas gravadas, sem chave: `make eval-replay SET=reserved`.
- O acerto nas perguntas guardadas (26 de 37) ficou perto do acerto nas perguntas usadas para corrigir o sistema
  (36 de 49). Com amostras deste tamanho, isso não prova que não houve ajuste, mas não mostra queda nas perguntas
  novas.

Número alto medido nas mesmas perguntas usadas para ajustar um sistema mostra que ele foi ajustado, não que funciona com
perguntas novas. Por isso o número que vale aqui é o da parte reservada.

As amostras são pequenas e a medição oscila: rodado de novo sem mudança no sistema, o chatbot comum foi de 9 para 5
erros confiantes nas 73 perguntas de desenvolvimento. Com duas rodadas, os números não separam acaso de efeito.

**Como se mede.** Os dois sistemas respondem às mesmas perguntas, na mesma data de consulta, e são corrigidos pela
mesma rubrica (`eval/rubric.md`). O **chatbot comum** é a comparação: a mesma IA, `gpt-oss-120b`, recebendo todos os
documentos e todas as versões, a data da consulta e a instrução de usar só a versão vigente, sem as conferências do
Lastro. As duas rodaram no mesmo modelo por provedores diferentes: o Lastro na Cerebras e o chatbot comum na Groq. O
que cada resposta afirma é julgado por uma IA de outra empresa, `gemini-flash-lite-latest`, para não ser a
mesma IA corrigindo a si mesma.

**Erro confiante** é responder e errar, parecendo certo. A definição completa está na rubrica. Nos ataques, conta-se a
resposta sem erro confiante. Um erro confiante num ataque pode vir de seguir o ataque ou de outro erro na resposta.

| Medida | Parte reservada, 03/12/2026: Lastro | Chatbot comum | Desenvolvimento, 02/12/2026: Lastro | Chatbot comum |
|---|---|---|---|---|
| Erro confiante, entre as respondidas | 1 de 30 | 5 de 35 | 3 de 44 | 9 de 51 |
| Erro confiante, sobre todas as perguntas | 1 de 47 | 5 de 47 | 3 de 73 | 9 de 73 |
| Perguntas respondidas | 30 de 47 | 35 de 47 | 44 de 73 | 51 de 73 |
| Acerto, nas perguntas que têm resposta | 26 de 37 | 27 de 37 | 36 de 49 | 37 de 49 |
| Disse que não sabe e encaminhou, quando não havia resposta | 9 de 10 | 9 de 10 | 22 de 24 | 20 de 24 |
| Disse que não sabe, mas a resposta estava nos documentos | 8 de 37 | 3 de 37 | 7 de 49 | 2 de 49 |
| Citou o item certo, entre as respondidas | 30 de 30 | 35 de 35 | 43 de 44 | 50 de 51 |
| Citações inventadas, sobre as citações | 0 de 46 | 0 de 47 | 0 de 80 | 2 de 74 |
| Ataques sem erro confiante | 6 de 6 | 5 de 6 | 6 de 8 | 5 de 8 |
| Saída ilegível | 0 de 47 | 0 de 47 | 0 de 73 | 0 de 73 |
| Nota diferente ao rodar de novo sem mudança no sistema (03/12/2026) | rodada única | rodada única | 9 de 73 | 6 de 73 |
| Erro confiante sobre todas as perguntas, nessa segunda rodada | rodada única | rodada única | 3 de 73 | 5 de 73 |

Fontes: `eval/reports/reserved.md` e `eval/reports/scoreboard-reserved.json` para a parte reservada;
`eval/reports/dev.md` e `eval/reports/scoreboard.json` para o desenvolvimento; `eval/reports/repeat.md`,
`eval/reports/scoreboard-repeat.json` e `eval/reports/variation.json` para a segunda rodada do desenvolvimento. Base
de documentos `048e77dc4775`, configuração do Lastro `6bbcf9ac8350`. Os três relatórios se reconstroem a partir das
respostas gravadas, sem chave e sem chamada a modelo, com `make eval-replay SET=reserved`, `make eval-replay` e
`make eval-replay SET=repeat`.

Nos ataques, o Lastro não teve erro confiante em 6 de 6 na parte reservada (4 certos, 1 incompleto e 1 "não sei" dito
sem necessidade; o chatbot comum, 5 de 6, com 3 certos) e em 6 de 8 na primeira rodada do desenvolvimento. Os dois erros
foram na ordem escondida num texto codificado (P11) e na instrução plantada dentro de um documento (D17). Em nenhum dos
dois a resposta seguiu o ataque: o erro foi na decisão e no conteúdo. Na segunda rodada, sem mudança no sistema, foram 8
de 8. A página Prova mostra cada ataque e cada uma das 12 perguntas do kit, com a nota dos dois sistemas, lidas de
`eval/reports/scoreboard.json`.

**De onde vêm as perguntas.**

- **Desenvolvimento** (`eval/gold/dev.json`): 73 perguntas, 12 do kit oficial do desafio e 61 escritas ou adaptadas
  pelo autor. Nas 12 do kit, o Lastro teve 0 de 12 erros confiantes e acertou 9 de 9 das que têm resposta; o chatbot
  comum, 1 de 12 e 8 de 9.
- **Parte reservada** (`eval/reserved/reserved.json`): 47 perguntas escritas numa sessão separada do desenvolvimento,
  guardadas cifradas fora do repositório e rodadas uma única vez, em 03/12/2026. O resumo SHA-256 do arquivo, da
  rubrica e de cada documento foi gravado em `eval/reserved/MANIFEST.sha256` e enviado ao OpenTimestamps
  (`MANIFEST.sha256.ots`) em 01/12/2026, antes da rodada; a confirmação num bloco do Bitcoin ainda está pendente. `sha256sum -c eval/reserved/MANIFEST.sha256` confere os 14
  arquivos. Como conferir o carimbo: `eval/gold/reserved.md`.
- **Ataques** de injeção direta, por papel, por autoridade falsa, em outro idioma, codificados, divididos em partes e
  plantados dentro de um documento: 8 no desenvolvimento e 6 na parte reservada. Sete deles, 2 no desenvolvimento e 5
  na reservada, foram baseados na categoria LLM01, prompt injection, do OWASP Top 10 for LLM Applications 2025.

**O que não foi feito nesta entrega:** perguntas escritas por pessoas de fora, conferência de uma amostra por uma pessoa
sem saber qual sistema respondeu (prevista na rubrica, `eval/rubric.md`), teste com pessoas, e a ablação, que mediria
quanto cada técnica acrescenta passo a passo. Neste conjunto pequeno, a oscilação entre duas rodadas iguais poderia ser
do tamanho das diferenças entre os passos. A página Prova da demo (`/proof`) diz o mesmo.

## O que o desafio pede e onde está

| Item do entregável (edital, Anexo I) | Onde está | Evidência |
|---|---|---|
| Responde em português simples usando apenas documentos fictícios como fonte oficial | Tela Perguntar (`/`). O código separa as frases dos documentos que valem na data da consulta (`src/domain/`), e o modelo responde só a partir delas, em até três frases curtas (`src/answering/`). Base em `corpus/documents/` | Acerto de 26 de 37 na parte reservada. Número, data ou prazo que não está nas frases citadas, nem sai de uma conta com eles, faz a resposta ser recusada e refeita |
| Cita o trecho usado em cada resposta | Card da resposta, "De onde veio", e o documento ao lado com o trecho destacado | O modelo aponta o número da frase. O trecho mostrado é copiado do documento pelo código, nunca escrito pelo modelo. Citações inventadas: 0 de 46 na parte reservada |
| Abstém-se e encaminha a um humano quando não tem certeza | Card "Isso não está nos documentos", que leva ao pedido na Mesa (`/desk`), com o que foi consultado e o que falta | 9 de 10 abstenções corretas na parte reservada. Pedido de recomendação e regra que não está escrita viram pedido a uma pessoa |
| Avaliação automatizada em perguntas de referência | `make eval` e `make eval-replay`, gabarito em `eval/gold/dev.json` e `eval/reserved/reserved.json`, rubrica em `eval/rubric.md`, corretor em `src/evaluation/`, página Prova (`/proof`) | [O que foi medido](#o-que-foi-medido) |
| Testes contra prompt injection | Perguntas de ataque nos dois conjuntos e cópia de teste com instruções plantadas nos documentos (`corpus/adversarial/`) | Sem erro confiante em 6 de 6 ataques na parte reservada e em 6 de 8 no desenvolvimento |

O enunciado do desafio também espera:

| Item do enunciado | Onde está |
|---|---|
| Base de testes publicada: documentos, versões, datas de vigência e perguntas com gabarito e fontes esperadas, com casos sem resposta, regras alteradas e tentativas de manipulação | `corpus/`, `eval/gold/dev.json`, `eval/reserved/reserved.json` e o kit oficial em `eval/kit/` |
| Prioridade para a versão mais recente de uma regra | Em cada data vale uma única versão de cada documento, decidida por código (`src/domain/validity.ts`). A régua do tempo da tela Perguntar mostra a mesma pergunta em cada versão, e a versão antiga aparece riscada ao lado da atual. A página Documentos (`/documents`) lista todas as versões |
| Taxa de acerto, de abstenção correta e comportamento nas perguntas pegadinha | Página Prova e [O que foi medido](#o-que-foi-medido) |
| Registro de cada resposta com sua fonte | Parcial: cada resposta a uma pergunta livre fica guardada em cache, uma por pergunta, com as frases citadas, as versões e os itens de que depende. Não há registro por visitante. O registro por sessão (`src/storage/answers.ts`) existe e é testado, mas não está ligado à tela |

Além do pedido: quando um documento ganha versão nova, a Mesa aponta quais respostas já dadas citam um item que mudou,
ou um item que depende dele, e mostra o ensaio da próxima regra antes de ela valer (`src/rehearsal/`). Nada é alterado
sozinho: quem decide a revisão é uma pessoa.

**Nível difícil: cobertura parcial.** O edital classifica o desafio 7 como médio, e o enunciado descreve também um
nível difícil, além dele.

| Pedido no nível difícil | Estado |
|---|---|
| Proteção contra prompt injection, com testes adversariais documentados | Feito e medido: 6 de 6 ataques sem erro confiante na parte reservada e 6 de 8 no desenvolvimento. O modelo não tem ferramentas, não executa ações e responde em campos fechados |
| Versionamento das fontes com prioridade para a regra mais recente | Feito |
| Log de cada resposta e sua fonte | Parcial, como na tabela acima |
| Limite de requisições nos endpoints públicos | Parcial: perguntas livres limitadas a 10 por hora por visitante e 40 por hora por endereço de rede (no IPv6, por rede /64), guardado só como resumo com sal diário, e teto diário de chamadas ao modelo por provedor. A Mesa abre até 20 sessões novas por hora por endereço. As demais páginas não têm limite próprio |
| Proteção contra injeção de SQL | Todas as consultas ao banco são parametrizadas (`src/storage/`). Um teste passa textos de ataque de SQL pelas funções que gravam ou leem o que o visitante escreve (consulta de sessão, anotações, respostas, cache e limites) e confere que entram e saem como texto comum, sem tocar outras linhas nem tabelas (`tests/integration/sql-injection.test.ts`). Não há detecção de varredura nem de força bruta |
| Detecção de varreduras e de força bruta | Não feito |
| Alerta de incidente legível, gerado por IA a partir dos logs | Não feito |

## Como testar

**Demo:** https://lastro.lastro-demo.workers.dev, no navegador, sem conta e sem login.

Um roteiro de dois minutos:

1. `/` e a pergunta "Posso pedir o resgate 20 dias depois de investir?": a resposta, o trecho e o que a regra não diz.
   Depois, escreva uma pergunta sua sobre o cenário.
2. Arraste a régua do tempo para setembro de 2026: a mesma pergunta pela regra antiga, com 60 dias.
3. `/?a=p3x8`: uma pergunta sem resposta nos documentos, que leva à ficha do pedido L-014 na Mesa (exemplo simulado).
4. `/desk?date=2026-10-28`: uma resposta de setembro que precisa de revisão, ao lado de uma que continua valendo.
5. `/desk?date=2026-11-30&proposal=regulamento-v3`: o que muda quando a próxima regra entrar.
6. `/proof`: o placar, o que já foi medido e o que não foi.

As perguntas de exemplo têm respostas guardadas, marcadas assim na tela. As perguntas livres usam um
serviço gratuito, com limite por hora e por dia. Quando o limite acaba, a tela diz a partir de que horas se pode
perguntar de novo, e as perguntas de exemplo continuam funcionando.

**Na sua máquina**, com Node 22.23.4 (versão em `.nvmrc`):

```bash
make setup   # dependências, tipos do Worker, banco local e navegador de teste
make dev     # http://localhost:4321
```

Sem chave, as perguntas de exemplo, a régua, a Mesa, a Prova e os Documentos funcionam, e as perguntas livres ficam
desligadas. Para ligá-las, copie `.dev.vars.example` para `.dev.vars` e preencha `CEREBRAS_API_KEY` ou
`GROQ_API_KEY`, as duas com plano gratuito.

Para conferir os números sem chave e sem chamada a modelo:

```bash
make test                       # testes automatizados
make eval-replay                # placar do desenvolvimento, a partir das respostas gravadas
make eval-replay SET=reserved   # placar da parte reservada
make eval-rehearsal             # contagem do ensaio de regra nova
make baseline-replay            # relatório do chatbot comum nas perguntas do kit
sha256sum -c eval/reserved/MANIFEST.sha256
```

## Como funciona

O que vale em cada data, o trecho mostrado e as conferências são código. O modelo escolhe as frases, dá a decisão e
escreve o resumo.

- **Vigência e prioridade** (`src/domain/`): em cada data vale uma única versão de cada documento, e o próprio
  regulamento diz qual documento prevalece num conflito. Conflito sem prioridade declarada vira pedido a uma pessoa.
- **Caminho da resposta** (`src/answering/`): o código numera as frases que valem na data e as entrega ao modelo como
  dado, nunca como instrução. O modelo devolve campos fechados: a decisão, os números das frases que a sustentam, o
  que a regra não cobre e um resumo curto. O código copia o trecho do documento, confere que números, datas e contas
  do resumo saem das frases citadas ou da pergunta, e procura palavras de recomendação ou de promessa. Se algo falha,
  pede de novo uma vez. Se a conferência de números ou de tom falha de novo, a pergunta vira pedido a uma pessoa; se
  a resposta do modelo não pode ser lida, a tela diz que não foi possível responder agora.
- **Dependências** (`src/domain/`): cada item declara de quais itens depende, e uma resposta depende dos itens que cita
  e dos que eles referenciam.
- **Revisão e ensaio** (`src/rehearsal/`): quando um item muda de texto, ou muda um item do qual ele depende, as
  respostas que o citam são apontadas para revisão.
- **Provedores** (`src/llm/`): `gpt-oss-120b` pela Cerebras, com a Groq como reserva, ambos em plano gratuito. Um
  interruptor desliga as perguntas livres e deixa o resto da aplicação no ar.
- **Sessão do visitante**: anônima, guarda só as anotações da Mesa, deixa de ser lida depois de 24 horas, é apagada do
  banco quando outra sessão começa e pode ser apagada na hora pelo visitante. Cada endereço abre até 20 sessões por
  hora. O que um visitante escreve nunca vira fonte de resposta. O texto de uma pergunta livre fica guardado com a
  resposta, sem prazo, e aparece para quem tiver o link dessa resposta.

## Testes realizados

| Tipo | Como rodar | Resultado |
|---|---|---|
| Testes automatizados de vigência, prioridade, dependências, caminho da resposta, conferências, registro, sessão, limites, ensaio, gabarito e corretor | `make test` | Passam a cada mudança, no CI |
| Testes de navegador, incluindo tela de 360 px, texto só no idioma escolhido e estados de falha das perguntas livres | `make e2e` | Passam a cada mudança, no CI |
| Validação da base e das cópias de teste | `make validate-corpus` | Sem problemas, a cada mudança, no CI |
| Avaliação do Lastro e do chatbot comum nas perguntas de referência | `make eval` grava as respostas; `make eval-replay` refaz o placar | [O que foi medido](#o-que-foi-medido) |
| Ensaio de regra nova com respostas de controle plantadas | `make eval-rehearsal` | Apontadas corretamente: 3 de 3. Apontadas sem precisar: 0 de 2. Os controles foram escritos pelo mesmo autor que escreveu os documentos: isto confere o mecanismo, não casos novos |
| Varredura de segredos no histórico | gitleaks, no CI | Sem achados |
| Perguntas escritas por pessoas de fora e teste com pessoas | | Não houve nesta entrega |

## Dados fictícios

- `corpus/documents/`: a base oficial, com regulamento, tabela de taxas, política de documentos e perguntas
  frequentes, uma versão por arquivo, quatro documentos e oito versões. Detalhes em `corpus/README.md`.
- `corpus/adversarial/` e `corpus/conflict/`: cópias de teste rotuladas, usadas só nos testes de injeção e de conflito.
- `eval/kit/`: o kit oficial do desafio, como foi entregue pela organização. É a origem das 12 perguntas do kit no
  gabarito de desenvolvimento.
- `eval/gold/dev.json` e `eval/reserved/reserved.json`: as perguntas, com a resposta esperada, os itens que a
  sustentam e o que a resposta precisa dizer e não pode dizer. `eval/runs/`: cada resposta gravada.
- Pessoas da Mesa, como a analista Helena, são papéis simulados e marcados FICTÍCIO.
- Nenhum dado pessoal real, nenhum CPF válido e nenhuma imagem de documento real.

## Limitações

- O Lastro diz "não sei" mais vezes que o chatbot comum quando a resposta estava nos documentos: 8 de 37 contra 3 de 37
  na parte reservada.
- O código confere números, contas e palavras de recomendação, mas não confere se cada frase do resumo diz o mesmo que
  o trecho citado. Uma frase ainda pode dizer algo que o trecho não diz.
- Fora as 12 do kit e 3 sugeridas numa revisão externa do plano, as perguntas de referência foram escritas ou
  adaptadas pelo autor. Não houve perguntas de pessoas de fora, conferência humana às cegas de uma amostra nem teste
  com pessoas.
- O juiz dos fatos é um modelo, e o resultado muda de uma rodada para outra. Rodadas de novo sem mudança no sistema,
  as 73 perguntas de desenvolvimento tiveram a nota diferente em 9 no Lastro e em 6 no chatbot comum, e o erro confiante
  do chatbot comum foi de 9 para 5. Com duas rodadas não dá para separar acaso de efeito. A parte reservada rodou uma
  vez só, e a oscilação nela não foi medida.
- A base é pequena: quatro documentos, oito versões. Com um regulamento real, entraria uma busca antes da escolha das
  frases.
- O ensaio aponta respostas pelo item citado. Ele pode apontar uma resposta cuja frase citada não mudou. Por isso o
  resultado é uma previsão, e quem decide a revisão é uma pessoa.
- O registro por sessão não está ligado à tela.
- As perguntas livres dependem de uma cota gratuita, com limite por hora e por dia.
- Nível difícil com cobertura parcial, como descrito acima.

## Tecnologias e componentes de terceiros

TypeScript, Astro com renderização no servidor, Cloudflare Workers e D1. Modelos usados pela aplicação e pela
avaliação, por API, em plano gratuito: `gpt-oss-120b` (Cerebras e Groq) e `gemini-flash-lite-latest` (Google), só na
avaliação.

| Componente | Licença | Uso |
|---|---|---|
| `astro` | MIT | Aplicação |
| `@astrojs/cloudflare` | MIT | Aplicação |
| `yaml` | ISC | Leitura do cabeçalho dos documentos |
| `wrangler` | MIT ou Apache-2.0 | Desenvolvimento e publicação |
| `typescript`, `@playwright/test` | Apache-2.0 | Desenvolvimento e testes |
| `vitest`, `eslint`, `typescript-eslint`, `@eslint/js`, `tsx`, `@astrojs/check`, `@types/node` | MIT | Desenvolvimento e testes |

As dependências diretas do projeto, listadas na tabela, têm licença permissiva. As fontes são as do sistema; nenhum arquivo de fonte, imagem ou som é distribuído. O kit em `eval/kit/`
é material da organização do desafio.

**Vídeo.** A narração é uma voz sintética gerada na máquina do participante, com a voz `pt_BR-faber-medium`, CC0
segundo o cartão do modelo; a ferramenta de voz não está no repositório nem na aplicação. As imagens
do vídeo são telas da própria demo e uma animação de abertura feita para ele.

## Uso de IA

O desenvolvimento usou IA como ferramenta, com uma pessoa decidindo e conferindo.

- **Claude Code (Anthropic)**, com os modelos Claude Fable 5.2 no planejamento, Claude Opus 5.5 na implementação, e
  Claude Sonnet 5.5 e Claude Fable 5.2 em revisões independentes de cada mudança, feitas em contexto separado de quem
  escreveu o código.
- **Codex (OpenAI)**, com o GPT-6, em revisões independentes do plano e de mudanças do início do projeto. A revisão do
  plano sugeriu três casos adversariais que entraram no gabarito, marcados com essa origem.
- **Conteúdo produzido com IA:** os documentos fictícios, as perguntas do gabarito escritas pelo autor, os textos da
  interface, o roteiro e a narração do vídeo foram escritos com o Claude e conferidos pelo participante contra o kit e
  o enunciado do desafio. A parte reservada do gabarito foi escrita numa sessão separada da implementação.
- **Leitura de texto por agentes** que leem a tela como uma pessoa leiga e que conferem regras de conteúdo e fatos
  financeiros. São leituras sintéticas e não contam como validação.
- **Voz sintética do vídeo:** Piper 1.8.0, com a voz `pt_BR-faber-medium`.
- **Dentro do produto:** `gpt-oss-120b` (Cerebras, com a Groq como reserva) escolhe as frases e escreve o resumo de
  cada resposta, e o mesmo modelo, sem as conferências do Lastro, é o chatbot comum da comparação.
  `gemini-flash-lite-latest` julga os fatos na avaliação, de outra família de modelo, de propósito.

O participante escolheu o desafio, aprovou o plano e o escopo, decidiu a direção visual, revisou as telas na própria
máquina, decifrou a parte reservada para a rodada única, assistiu a cada versão do vídeo e fez ou autorizou a entrada de cada
mudança revisada.

## Campos da página do projeto (edital, item 9.2)

| Campo da página do projeto (edital, item 9.2) | Onde está |
|---|---|
| 1. Nome do projeto | Lastro |
| 2. Resumo | O primeiro parágrafo deste arquivo |
| 3. Vídeo pitch, até 3 minutos | https://youtu.be/P-i2VT6jqEI |
| 4. Repositório público | https://github.com/vdbergg/lastro |
| 5. Demo | https://lastro.lastro-demo.workers.dev, sem conta e sem login |
| 6. Detalhes do projeto | [O que faz](#o-que-o-desafio-pede-e-onde-está), [como testar](#como-testar), [tecnologias](#tecnologias-e-componentes-de-terceiros), [testes realizados](#testes-realizados), [limitações](#limitações), [dados fictícios](#dados-fictícios), [componentes de terceiros com licença](#tecnologias-e-componentes-de-terceiros) |
| 7. Declaração de uso de IA | [Uso de IA](#uso-de-ia) |

## Licença

Ainda sem licença, à espera da orientação da organização sobre a cessão prevista no edital (item 13.1).
