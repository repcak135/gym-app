-- Monthly summary push (0.9.34): phones that want "Twój listopad w skrócie czeka" on the 1st.
-- Only the push address (endpoint + keys) under the phone's random push id, and the language.
-- No workout data: the numbers are computed on the phone when the notification is opened.
CREATE TABLE month_push (
  id TEXT PRIMARY KEY,       -- push id of the phone (same as the Device Durable Object name)
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  lang TEXT NOT NULL,        -- 'pl' | 'en'
  created_at INTEGER NOT NULL,
  last_month TEXT            -- 'YYYY-MM' of the last summary sent, so cron retries never send twice
);
