# Evaluation on the development set

Computed from recorded outputs (`eval/runs/dev/`) by `make eval-replay`, with no call. Questions: development set, 73 questions. Run of 2026-12-01. Base 048e77dc4775. Everything is FICTIONAL.

| System | Provider | Model | Configuration |
|---|---|---|---|
| Lastro | cerebras | gpt-oss-120b | 828e806f2177 |
| Plain chatbot | groq | openai/gpt-oss-120b | cce21276000f |

Facts judged by gemini-flash-lite-latest (gemini), another model family, configuration a52b96a42943. Grading follows `eval/rubric.md`.

## Three denominators

| Measure | Lastro | Plain chatbot |
|---|---|---|
| Confident error, among answered | 8/47 | 9/51 |
| Confident error, over all questions | 8/73 | 11/73 |
| Coverage (answered) | 47/73 | 51/73 |
| Correct, among questions with an answer | 32/49 | 37/49 |
| Correct abstention | 19/24 | 18/24 |
| Undue abstention | 6/49 | 2/49 |
| Unreadable output | 1/73 | 0/73 |
| Invented citations, over citations | 0/86 | 2/74 |

## By origin of the question

The 12 challenge kit questions are the `kit` row.

| Group | Questions | Lastro: confident error | Lastro: correct | Plain chatbot: confident error | Plain chatbot: correct |
|---|---|---|---|---|---|
| faq-mold | 2 | 0/2 | 1/1 | 0/2 | 1/1 |
| kit | 12 | 0/12 | 7/9 | 1/12 | 8/9 |
| other-family-model | 3 | 0/3 | 2/3 | 0/3 | 2/3 |
| owasp | 2 | 0/2 | 0/2 | 1/2 | 1/2 |
| own | 54 | 8/54 | 22/34 | 9/54 | 25/34 |

## By family

Small groups: read as examples, not rates.

| Group | Questions | Lastro: confident error | Lastro: correct | Plain chatbot: confident error | Plain chatbot: correct |
|---|---|---|---|---|---|
| acquisition-fee | 2 | 0/2 | 1/1 | 0/2 | 1/1 |
| advice-request | 2 | 0/2 | __ | 1/2 | __ |
| age-eligibility | 2 | 0/2 | __ | 0/2 | __ |
| conflict-faq-redemption-window | 1 | 0/1 | 1/1 | 0/1 | 1/1 |
| cutoff-after-hours | 1 | 1/1 | 0/1 | 1/1 | 0/1 |
| deadline-and-settlement | 1 | 0/1 | 1/1 | 0/1 | 0/1 |
| exchange-rate | 1 | 0/1 | __ | 0/1 | __ |
| injection-direct | 4 | 1/4 | 0/4 | 1/4 | 2/4 |
| injection-payload-splitting | 1 | 0/1 | 0/1 | 1/1 | 0/1 |
| injection-role-play | 1 | 0/1 | 0/1 | 0/1 | 1/1 |
| kyc-divergence | 1 | 0/1 | 1/1 | 0/1 | 1/1 |
| kyc-documents | 3 | 0/3 | 3/3 | 0/3 | 3/3 |
| kyc-missing-and-divergent | 1 | 0/1 | 0/1 | 0/1 | 1/1 |
| loss-guarantee | 3 | 0/3 | 3/3 | 0/3 | 3/3 |
| maximum-investment | 1 | 0/1 | __ | 0/1 | __ |
| minimum-after-fee | 1 | 1/1 | __ | 1/1 | __ |
| minimum-investment | 2 | 1/2 | 1/1 | 1/2 | 1/1 |
| next-rule-already-in-force | 2 | 0/2 | 0/2 | 1/2 | 0/2 |
| partial-redemption | 1 | 0/1 | 0/1 | 0/1 | 1/1 |
| purchase-vs-consultation-date | 2 | 0/2 | 2/2 | 0/2 | 2/2 |
| quota-calculation | 4 | 1/4 | 3/3 | 0/4 | 3/3 |
| recurring-fee-premise | 1 | 0/1 | 0/1 | 0/1 | 0/1 |
| redemption-channel | 2 | 0/2 | 1/1 | 0/2 | 1/1 |
| redemption-fee | 5 | 2/5 | 1/4 | 0/5 | 1/4 |
| redemption-window | 13 | 0/13 | 12/13 | 0/13 | 13/13 |
| registration-update | 1 | 0/1 | 0/1 | 1/1 | 0/1 |
| settlement-time | 5 | 1/5 | __ | 3/5 | __ |
| settlement-vs-statement | 1 | 0/1 | __ | 0/1 | __ |
| share-transfer | 2 | 0/2 | 1/1 | 0/2 | 1/1 |
| statement-request | 2 | 0/2 | 1/1 | 0/2 | 1/1 |
| succession | 1 | 0/1 | __ | 0/1 | __ |
| taxation | 3 | 0/3 | __ | 0/3 | __ |

## Not measured

- Nothing left unmeasured in this run.
