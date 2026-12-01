CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL
);

CREATE TABLE answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  recorded_at TEXT NOT NULL,
  question_date TEXT NOT NULL,
  decision TEXT NOT NULL,
  corpus_hash TEXT NOT NULL,
  config_hash TEXT NOT NULL,
  provider TEXT NOT NULL,
  latency_ms INTEGER,
  failed_check TEXT,
  body TEXT NOT NULL
);

CREATE INDEX answers_session ON answers (session_id);

CREATE TABLE answer_refs (
  answer_id INTEGER NOT NULL REFERENCES answers (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('cited', 'dependency')),
  document TEXT NOT NULL,
  item TEXT NOT NULL,
  version INTEGER NOT NULL,
  PRIMARY KEY (answer_id, role, document, item, version)
);

CREATE INDEX answer_refs_item ON answer_refs (document, item, version);

UPDATE schema_info SET value = '2' WHERE key = 'version';
