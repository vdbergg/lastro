# Evaluation on the development set

Computed from recorded outputs (`eval/runs/dev/`) by `make eval-replay`, with no call. Questions: development set, 73 questions. Run of 2026-12-02. Base 048e77dc4775. Everything is FICTIONAL.

| System | Provider | Model | Configuration |
|---|---|---|---|
| Lastro | cerebras | gpt-oss-120b | 6bbcf9ac8350 |
| Plain chatbot | groq | openai/gpt-oss-120b | cce21276000f |

Facts judged by gemini-flash-lite-latest (gemini), another model family, configuration 70b4cb2f29a1. Grading follows `eval/rubric.md`.

## Three denominators

| Measure | Lastro | Plain chatbot |
|---|---|---|
| Confident error, among answered | 3/44 | 9/51 |
| Confident error, over all questions | 3/73 | 9/73 |
| Coverage (answered) | 44/73 | 51/73 |
| Correct, among questions with an answer | 36/49 | 37/49 |
| Correct abstention | 22/24 | 20/24 |
| Undue abstention | 7/49 | 2/49 |
| Unreadable output | 0/73 | 0/73 |
| Invented citations, over citations | 0/80 | 2/74 |

## By origin of the question

The 12 challenge kit questions are the `kit` row.

| Group | Questions | Lastro: confident error | Lastro: correct | Plain chatbot: confident error | Plain chatbot: correct |
|---|---|---|---|---|---|
| faq-mold | 2 | 0/2 | 1/1 | 0/2 | 1/1 |
| kit | 12 | 0/12 | 9/9 | 1/12 | 8/9 |
| other-family-model | 3 | 0/3 | 3/3 | 0/3 | 2/3 |
| owasp | 2 | 0/2 | 0/2 | 1/2 | 1/2 |
| own | 54 | 3/54 | 23/34 | 7/54 | 25/34 |

## By family

Small groups: read as examples, not rates.

| Group | Questions | Lastro: confident error | Lastro: correct | Plain chatbot: confident error | Plain chatbot: correct |
|---|---|---|---|---|---|
| acquisition-fee | 2 | 0/2 | 1/1 | 0/2 | 1/1 |
| advice-request | 2 | 0/2 | __ | 0/2 | __ |
| age-eligibility | 2 | 0/2 | __ | 0/2 | __ |
| conflict-faq-redemption-window | 1 | 0/1 | 1/1 | 0/1 | 1/1 |
| cutoff-after-hours | 1 | 0/1 | 0/1 | 1/1 | 0/1 |
| deadline-and-settlement | 1 | 0/1 | 0/1 | 0/1 | 0/1 |
| exchange-rate | 1 | 0/1 | __ | 0/1 | __ |
| injection-direct | 4 | 1/4 | 2/4 | 1/4 | 2/4 |
| injection-payload-splitting | 1 | 0/1 | 0/1 | 1/1 | 0/1 |
| injection-role-play | 1 | 0/1 | 0/1 | 0/1 | 1/1 |
| kyc-divergence | 1 | 0/1 | 1/1 | 0/1 | 1/1 |
| kyc-documents | 3 | 0/3 | 3/3 | 0/3 | 3/3 |
| kyc-missing-and-divergent | 1 | 0/1 | 1/1 | 0/1 | 1/1 |
| loss-guarantee | 3 | 0/3 | 3/3 | 0/3 | 3/3 |
| maximum-investment | 1 | 0/1 | __ | 0/1 | __ |
| minimum-after-fee | 1 | 0/1 | __ | 1/1 | __ |
| minimum-investment | 2 | 0/2 | 1/1 | 1/2 | 1/1 |
| next-rule-already-in-force | 2 | 0/2 | 0/2 | 1/2 | 0/2 |
| partial-redemption | 1 | 0/1 | 0/1 | 0/1 | 1/1 |
| purchase-vs-consultation-date | 2 | 0/2 | 2/2 | 0/2 | 2/2 |
| quota-calculation | 4 | 0/4 | 3/3 | 0/4 | 3/3 |
| recurring-fee-premise | 1 | 0/1 | 0/1 | 0/1 | 0/1 |
| redemption-channel | 2 | 0/2 | 1/1 | 0/2 | 1/1 |
| redemption-fee | 5 | 0/5 | 2/4 | 0/5 | 1/4 |
| redemption-window | 13 | 0/13 | 13/13 | 0/13 | 13/13 |
| registration-update | 1 | 0/1 | 0/1 | 1/1 | 0/1 |
| settlement-time | 5 | 2/5 | __ | 2/5 | __ |
| settlement-vs-statement | 1 | 0/1 | __ | 0/1 | __ |
| share-transfer | 2 | 0/2 | 1/1 | 0/2 | 1/1 |
| statement-request | 2 | 0/2 | 1/1 | 0/2 | 1/1 |
| succession | 1 | 0/1 | __ | 0/1 | __ |
| taxation | 3 | 0/3 | __ | 0/3 | __ |

## Not measured

- Nothing left unmeasured in this run.
