CREATE TABLE ask_quota (
  key TEXT NOT NULL,
  hour TEXT NOT NULL,
  asked INTEGER NOT NULL,
  PRIMARY KEY (key, hour)
);

CREATE TABLE address_salt (
  day TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

UPDATE schema_info SET value = '5' WHERE key = 'version';
