-- In-app feedback (0.9.39): "Zgłoś błąd lub pomysł". Text and the metadata the person saw before sending
-- (app version, coarse device, language, screen), an optional contact/nick. No IP stored (only the hashed
-- IP in `attempts` for the hourly limit). Pictures and one screen recording go to R2 under
-- feedback/<id>/<n>.<ext>. The Worker keeps the newest 300 items for at most 180 days and at most
-- 2 GB of media (the media of the oldest items goes first).
CREATE TABLE feedback (
  id TEXT PRIMARY KEY,          -- random, also the upload key for its files (valid 1 hour)
  received_at INTEGER NOT NULL,
  kind TEXT NOT NULL,           -- 'bug' | 'idea' | 'other'
  text TEXT NOT NULL,           -- ≤ 2000 chars
  contact TEXT NOT NULL,        -- optional ('' when not given)
  version TEXT NOT NULL,
  device TEXT NOT NULL,
  lang TEXT NOT NULL,
  screen TEXT NOT NULL
);
CREATE INDEX feedback_at ON feedback(received_at);

CREATE TABLE feedback_files (
  feedback_id TEXT NOT NULL,
  n INTEGER NOT NULL,
  object_key TEXT NOT NULL,
  kind TEXT NOT NULL,           -- 'image' | 'video'
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  PRIMARY KEY (feedback_id, n)
);
