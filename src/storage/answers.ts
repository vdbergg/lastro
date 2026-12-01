import type { Answer, Decision, VersionedRef } from '../domain/model';
import type { Period } from '../domain/validity';
import type { SqlDatabase } from './database';
import type { Session } from './sessions';

export interface AnswerRun {
  provider: string;
  latencyMs: number | null;
  failedCheck: string | null;
}

export interface StoredAnswer extends AnswerRun {
  id: number;
  recordedAt: string;
  answer: Answer;
}

export interface PublicRecord {
  recordedAt: string;
  date: string;
  decision: Decision;
  cited: VersionedRef[];
  validity: Period;
  corpusHash: string;
  configHash: string;
}

const versioned = ({ document, item, version }: VersionedRef): VersionedRef => ({ document, item, version });

function refRows(answer: Answer) {
  const rows = [...answer.citations.map(({ source }) => ({ role: 'cited', ...versioned(source) })), ...answer.dependsOn.map((ref) => ({ role: 'dependency', ...versioned(ref) }))];
  return [...new Map(rows.map((row) => [`${row.role}:${row.document}#${row.item}@${row.version}`, row])).values()];
}

export async function recordAnswer(db: SqlDatabase, session: Session, answer: Answer, run: AnswerRun, now: Date): Promise<number> {
  const [inserted] = await db.batch([
    db
      .prepare(
        `INSERT INTO answers (session_id, recorded_at, question_date, decision, corpus_hash, config_hash, provider, latency_ms, failed_check, body)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(session.id, now.toISOString(), answer.question.date, answer.decision, answer.corpusHash, answer.configHash, run.provider, run.latencyMs, run.failedCheck, JSON.stringify(answer)),
    db
      .prepare(
        `INSERT INTO answer_refs (answer_id, role, document, item, version)
         SELECT (SELECT max(id) FROM answers), value ->> 'role', value ->> 'document', value ->> 'item', value ->> 'version' FROM json_each(?)`,
      )
      .bind(JSON.stringify(refRows(answer))),
  ]);
  return (inserted.results[0] as { id: number }).id;
}

interface AnswerRow {
  id: number;
  recordedAt: string;
  provider: string;
  latencyMs: number | null;
  failedCheck: string | null;
  body: string;
}

export async function answersOf(db: SqlDatabase, session: Session): Promise<StoredAnswer[]> {
  const { results } = await db
    .prepare(
      `SELECT id, recorded_at AS recordedAt, provider, latency_ms AS latencyMs, failed_check AS failedCheck, body
       FROM answers WHERE session_id = ? ORDER BY id`,
    )
    .bind(session.id)
    .all<AnswerRow>();
  return results.map(({ body, ...row }) => ({ ...row, answer: JSON.parse(body) as Answer }));
}

export function publicRecord({ recordedAt, answer }: StoredAnswer): PublicRecord {
  return {
    recordedAt,
    date: answer.question.date,
    decision: answer.decision,
    cited: refRows(answer).filter((row) => row.role === 'cited').map(versioned),
    validity: answer.validity,
    corpusHash: answer.corpusHash,
    configHash: answer.configHash,
  };
}
