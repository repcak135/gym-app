-- Import samples (0.9.32): a friend's export file the app did not recognise, sent only after they
-- saw it and tapped "Wyślij próbkę". Header + at most 20 rows, no nick, no account, no IP.
-- The Worker keeps the newest 200 for at most 90 days.
CREATE TABLE import_samples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  received_at INTEGER NOT NULL,
  version TEXT NOT NULL,
  kind TEXT NOT NULL,        -- 'csv' | 'xlsx'
  app TEXT NOT NULL,         -- "z jakiej aplikacji?" (optional, may be '')
  sample TEXT NOT NULL       -- CSV text, ≤ 20 KB
);
CREATE INDEX import_samples_at ON import_samples(received_at);
