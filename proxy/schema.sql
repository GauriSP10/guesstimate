-- Database for the Guesstimate proxy (Cloudflare D1, which is SQLite).
-- Apply once with:  npx wrangler d1 execute guesstimate --remote --file=schema.sql
-- Safe to run again: every statement is "if not exists".

-- The shared pool: AI questions that passed the checks, plus anonymous recommend counts.
-- No player information is stored here.
CREATE TABLE IF NOT EXISTS questions (
  id       TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  prompt   TEXT NOT NULL,
  norm     TEXT NOT NULL UNIQUE, -- the prompt with case and punctuation removed, to stop exact repeats
  body     TEXT NOT NULL,        -- the validated question as JSON
  up       INTEGER NOT NULL DEFAULT 0,
  down     INTEGER NOT NULL DEFAULT 0,
  hidden   INTEGER NOT NULL DEFAULT 0,
  created  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS questions_by_category ON questions (category, hidden);

-- Request counters for the rate limits. Rows expire and are cleaned up as they go.
CREATE TABLE IF NOT EXISTS counters (
  key     TEXT PRIMARY KEY,
  n       INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
