CREATE TABLE model_calls (
  day TEXT NOT NULL,
  provider TEXT NOT NULL,
  calls INTEGER NOT NULL,
  PRIMARY KEY (day, provider)
);

CREATE TABLE answer_cache (
  key TEXT PRIMARY KEY,
  outcome TEXT NOT NULL,
  created_at TEXT NOT NULL
);

UPDATE schema_info SET value = '4' WHERE key = 'version';
