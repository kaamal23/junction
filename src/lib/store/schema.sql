-- Junction local store. SQLite on native, mirrored shape in IndexedDB for PWA.
-- Media is written to disk and referenced by path. No blobs in here; that is
-- how other clients end up with multi-GB databases.

PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;

CREATE TABLE IF NOT EXISTS conversations (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL DEFAULT 'New chat',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  backend_id  TEXT,
  model       TEXT,
  archived    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role            TEXT NOT NULL,
  content         TEXT NOT NULL, -- JSON ContentPart[]
  created_at      INTEGER NOT NULL,
  backend_id      TEXT,
  model           TEXT
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation
  ON messages(conversation_id, created_at);

CREATE TABLE IF NOT EXISTS media (
  id          TEXT PRIMARY KEY,
  message_id  TEXT REFERENCES messages(id) ON DELETE CASCADE,
  path        TEXT NOT NULL,  -- on-disk path, not a blob
  mime        TEXT NOT NULL,
  width       INTEGER,
  height      INTEGER,
  workflow    TEXT,           -- JSON graph that produced it, when known
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS backends (
  id            TEXT PRIMARY KEY,
  label         TEXT NOT NULL,
  kind          TEXT NOT NULL,
  base_url      TEXT NOT NULL,
  default_model TEXT,
  headers       TEXT,
  enabled       INTEGER NOT NULL DEFAULT 1
  -- API keys live in the OS keychain, keyed by backend id. Never here.
);

CREATE TABLE IF NOT EXISTS presets (
  id      TEXT PRIMARY KEY,
  kind    TEXT NOT NULL, -- 'sampler' | 'persona' | 'workflow'
  name    TEXT NOT NULL,
  payload TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plugins (
  id        TEXT PRIMARY KEY,
  version   TEXT NOT NULL,
  manifest  TEXT NOT NULL,
  source    TEXT,
  hash      TEXT,
  enabled   INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS kv (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
