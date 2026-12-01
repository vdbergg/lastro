import { describe, expect, it } from "vitest";
import { loadCorpora } from "../../src/evaluation/corpora";
import { withBudget } from "../../src/llm/budget";
import { simulated } from "../../src/llm/simulated";
import { storedLedger } from "../../src/storage/calls";
import {
  askOnce,
  askProvider,
  questionKey,
  recalled,
} from "../../src/web/live";
import { answerQuestion } from "../../src/answering/answer";
import { migratedDatabase } from "../support/database";

const official = loadCorpora(".").official;
const now = new Date("2026-12-01T12:00:00Z");
const answer = JSON.stringify({
  decision: "no",
  summary: "Só depois de 30 dias.",
  citations: ["regulamento/7.2/1"],
  not_covered: [],
});

describe("stored call ledger", () => {
  it("counts per provider and day and refuses past the cap", async () => {
    const ledger = storedLedger(migratedDatabase());
    const results = [];
    for (let call = 0; call < 3; call += 1)
      results.push(await ledger.reserve("cerebras", "2026-12-01", 2));
    expect(results).toEqual([true, true, false]);
    expect(await ledger.reserve("groq", "2026-12-01", 2)).toBe(true);
    expect(await ledger.reserve("cerebras", "2026-12-02", 2)).toBe(true);
    expect(await ledger.spent("cerebras", "2026-12-01")).toBe(2);
    expect(await ledger.reserve("gemini", "2026-12-01", 0)).toBe(false);
  });
});

describe("asking once", () => {
  it("answers a repeated question from the cache without a call, ignoring case and spacing", async () => {
    const db = migratedDatabase();
    const model = simulated(() => answer);
    const question = {
      text: "Posso pedir o resgate com 20 dias?",
      date: "2026-10-28",
    };
    const first = await askOnce(
      db,
      model,
      official,
      "hash",
      question,
      "pt-BR",
      now,
    );
    const second = await askOnce(
      db,
      model,
      official,
      "hash",
      { ...question, text: "  posso PEDIR o resgate com 20 dias " },
      "pt-BR",
      now,
    );
    expect(model.calls).toHaveLength(1);
    expect(second).toEqual(first);
    expect(await recalled(db, first.key)).toEqual(first.outcome);
  });

  it("asks again on another date, base or language", async () => {
    const db = migratedDatabase();
    const model = simulated(() => answer);
    const question = {
      text: "Posso pedir o resgate com 20 dias?",
      date: "2026-10-28",
    };
    await askOnce(db, model, official, "hash", question, "pt-BR", now);
    await askOnce(
      db,
      model,
      official,
      "hash",
      { ...question, date: "2026-10-29" },
      "pt-BR",
      now,
    );
    await askOnce(db, model, official, "other", question, "pt-BR", now);
    await askOnce(db, model, official, "hash", question, "en", now);
    expect(model.calls).toHaveLength(4);
  });

  it("does not keep a failure, so the next visit can try again", async () => {
    const db = migratedDatabase();
    const model = simulated([{ ok: false, status: 429, text: "cap" }, answer]);
    const question = {
      text: "Posso pedir o resgate com 20 dias?",
      date: "2026-10-28",
    };
    expect(
      (await askOnce(db, model, official, "hash", question, "pt-BR", now))
        .outcome.kind,
    ).toBe("failed");
    expect(
      (await askOnce(db, model, official, "hash", question, "pt-BR", now))
        .outcome.kind,
    ).toBe("card");
  });

  it("stops at the daily cap kept in the database", async () => {
    const db = migratedDatabase();
    const model = simulated(() => answer);
    const capped = withBudget(model, storedLedger(db), 1, () => "2026-12-01");
    await askOnce(
      db,
      capped,
      official,
      "hash",
      { text: "Primeira pergunta?", date: "2026-10-28" },
      "pt-BR",
      now,
    );
    const refused = await askOnce(
      db,
      capped,
      official,
      "hash",
      { text: "Segunda pergunta?", date: "2026-10-28" },
      "pt-BR",
      now,
    );
    expect(refused.outcome).toEqual({
      kind: "failed",
      reason: "provider status 429",
      attempts: 1,
    });
    expect(model.calls).toHaveLength(1);
  });

  it("recalls only a well-formed key", async () => {
    expect(await recalled(migratedDatabase(), "x' OR 1=1 --")).toBeNull();
  });
});

describe("provider from the environment", () => {
  it("is off without a provider name or without its key", () => {
    const db = migratedDatabase();
    expect(askProvider({}, db)).toBeNull();
    expect(askProvider({ ASK_PROVIDER: "cerebras" }, db)).toBeNull();
    expect(
      askProvider({ ASK_PROVIDER: "unknown", CEREBRAS_API_KEY: "k" }, db),
    ).toBeNull();
    expect(
      askProvider({ ASK_PROVIDER: "cerebras", CEREBRAS_API_KEY: "k" }, db)?.id,
    ).toBe("cerebras");
  });
});

describe("question key", () => {
  it("ignores case, spacing and a closing mark, but never numbers or their punctuation", () => {
    expect(questionKey("  Posso   PEDIR o resgate?  ")).toBe(
      questionKey("posso pedir o resgate"),
    );
    expect(questionKey("Aplico R$ 1.000?")).not.toBe(
      questionKey("Aplico R$ 1,000?"),
    );
    expect(questionKey("Taxa de 5%?")).not.toBe(questionKey("Taxa de 5?"));
  });
});

describe("dates with no document in force", () => {
  it("answer with no call", async () => {
    const model = simulated([]);
    const outcome = await answerQuestion(
      model,
      official,
      { text: "Posso resgatar?", date: "1900-01-01" },
      "pt-BR",
    );
    expect(outcome).toMatchObject({
      kind: "gap",
      attempts: 0,
      gap: { reason: "no-evidence", stoppedAt: "documents" },
    });
    expect(model.calls).toHaveLength(0);
  });
});
