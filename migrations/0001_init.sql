-- AuraTracker: schema iniziale.
-- Convenzioni: ID TEXT (crypto.randomUUID), timestamp INTEGER in ms UTC,
-- valori dell'aura TEXT con la stringa decimale esatta (+ aura_sort REAL per ordinare).
-- Le migrazioni successive devono essere SOLO additive: vengono applicate a ogni deploy.

CREATE TABLE users (
  id                  TEXT PRIMARY KEY,
  username            TEXT NOT NULL,
  display_name        TEXT NOT NULL,
  password_hash       TEXT NOT NULL,
  password_salt       TEXT NOT NULL,
  password_iterations INTEGER NOT NULL,
  avatar_key          TEXT,
  created_at          INTEGER NOT NULL
);
CREATE UNIQUE INDEX users_username_uq ON users (username COLLATE NOCASE);

-- id = SHA-256 esadecimale del token: il token vero vive solo nel cookie.
CREATE TABLE sessions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

-- key = 'ip:<ip>' oppure 'user:<username minuscolo>'.
CREATE TABLE login_attempts (
  key          TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL
);

CREATE TABLE groups (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  emoji       TEXT NOT NULL DEFAULT '✨',
  image_key   TEXT,
  invite_code TEXT NOT NULL,
  created_by  TEXT NOT NULL REFERENCES users (id),
  created_at  INTEGER NOT NULL
);
CREATE UNIQUE INDEX groups_invite_code_uq ON groups (invite_code);

CREATE TABLE group_members (
  group_id  TEXT NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  user_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role      TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  aura      TEXT NOT NULL DEFAULT '0',
  aura_sort REAL NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX group_members_leaderboard_idx ON group_members (group_id, aura_sort DESC);
CREATE INDEX group_members_user_idx ON group_members (user_id);

CREATE TABLE posts (
  id             TEXT PRIMARY KEY,
  group_id       TEXT NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  author_id      TEXT NOT NULL REFERENCES users (id),
  target_user_id TEXT NOT NULL REFERENCES users (id),
  body           TEXT NOT NULL,
  image_key      TEXT,
  proposed_value TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'invalid')),
  created_at     INTEGER NOT NULL,
  closes_at      INTEGER NOT NULL,
  closed_at      INTEGER,
  eligible_count INTEGER,
  result_avg     TEXT,
  result_voters  INTEGER,
  result_min     TEXT,
  result_max     TEXT
);
CREATE INDEX posts_feed_idx ON posts (group_id, created_at DESC, id DESC);
CREATE INDEX posts_open_idx ON posts (status, closes_at);
CREATE INDEX posts_target_idx ON posts (group_id, target_user_id, created_at DESC);

CREATE TABLE votes (
  post_id    TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  value      TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX votes_user_idx ON votes (user_id);

CREATE TABLE comments (
  id         TEXT PRIMARY KEY,
  post_id    TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  author_id  TEXT NOT NULL REFERENCES users (id),
  body       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX comments_post_idx ON comments (post_id, created_at);

CREATE TABLE reactions (
  post_id    TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  emoji      TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, user_id, emoji)
);

CREATE TABLE notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type       TEXT NOT NULL CHECK (type IN ('post_about_you', 'vote_closed', 'vote_needed')),
  group_id   TEXT REFERENCES groups (id) ON DELETE CASCADE,
  post_id    TEXT REFERENCES posts (id) ON DELETE CASCADE,
  actor_id   TEXT REFERENCES users (id),
  read_at    INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_unread_idx ON notifications (user_id, read_at);

-- Una riga per ogni variazione d'aura (grafico, classifica settimanale).
-- UNIQUE(post_id): un post può assegnare aura una volta sola.
CREATE TABLE aura_history (
  id               TEXT PRIMARY KEY,
  group_id         TEXT NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  user_id          TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  post_id          TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  delta            TEXT NOT NULL,
  total_after      TEXT NOT NULL,
  total_after_sort REAL NOT NULL,
  created_at       INTEGER NOT NULL
);
CREATE UNIQUE INDEX aura_history_post_uq ON aura_history (post_id);
CREATE INDEX aura_history_member_idx ON aura_history (group_id, user_id, created_at);
CREATE INDEX aura_history_group_time_idx ON aura_history (group_id, created_at);

-- Tabella "asserzione" per i db.batch(): uno statement
--   INSERT INTO batch_guard (ok) SELECT NULL WHERE <condizione violata>
-- viola il NOT NULL solo se la condizione non vale più, e così annulla l'intero batch.
-- Resta sempre vuota.
CREATE TABLE batch_guard (
  ok INTEGER NOT NULL
);
