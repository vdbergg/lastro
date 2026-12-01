CREATE TABLE drafts (
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  request TEXT NOT NULL,
  text TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (session_id, request)
);

UPDATE schema_info SET value = '3' WHERE key = 'version';
