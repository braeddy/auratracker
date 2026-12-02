-- Migrazione 0007 (solo additiva): da app a gruppi a social ad amici.
--
-- I post non appartengono più a un gruppo e l'aura è una sola per utente.
-- Non potendo togliere colonne o vincoli alle tabelle esistenti senza ricostruirle, il nuovo modello
-- vive in tabelle nuove e i dati esistenti vengono COPIATI (stessi id: i link vecchi funzionano).
-- Le tabelle vecchie (posts, votes, comments, reactions, aura_history, notifications, friend_notifications)
-- restano intatte: una versione precedente del Worker (rollback) le trova come le aveva lasciate.

-- ── Aura unica per utente ─────────────────────────────────────────────────────────────
ALTER TABLE users ADD COLUMN aura TEXT NOT NULL DEFAULT '0';
ALTER TABLE users ADD COLUMN aura_sort REAL NOT NULL DEFAULT 0;
CREATE INDEX idx_users_aura ON users (aura_sort DESC);

-- ── Post (senza gruppo) ───────────────────────────────────────────────────────────────
CREATE TABLE feed_posts (
  id              TEXT PRIMARY KEY,
  author_id       TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  target_user_id  TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  body            TEXT NOT NULL,
  image_key       TEXT,
  proposed_value  TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'invalid')),
  created_at      INTEGER NOT NULL,
  closes_at       INTEGER NOT NULL,
  closed_at       INTEGER,
  -- aventi diritto al voto, salvati alla creazione (vedi feed_post_voters)
  eligible_count  INTEGER NOT NULL DEFAULT 0,
  result_avg      TEXT,
  result_voters   INTEGER,
  result_min      TEXT,
  result_max      TEXT,
  vote_rev        INTEGER NOT NULL DEFAULT 0,
  -- solo per i post copiati dai gruppi (informativo, senza vincolo: il gruppo può sparire)
  legacy_group_id TEXT
);
CREATE INDEX idx_feed_posts_time ON feed_posts (created_at DESC, id DESC);
CREATE INDEX idx_feed_posts_target ON feed_posts (target_user_id, created_at DESC);
CREATE INDEX idx_feed_posts_author ON feed_posts (author_id, created_at DESC);
CREATE INDEX idx_feed_posts_open ON feed_posts (status, closes_at);
CREATE INDEX idx_feed_posts_image ON feed_posts (image_key) WHERE image_key IS NOT NULL;

-- Chi può votare il post: fissato quando il post nasce (chi diventa amico dopo non cambia il conteggio).
CREATE TABLE feed_post_voters (
  post_id TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX idx_feed_post_voters_user ON feed_post_voters (user_id);

CREATE TABLE feed_votes (
  post_id    TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  value      TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX idx_feed_votes_user ON feed_votes (user_id);

CREATE TABLE feed_comments (
  id         TEXT PRIMARY KEY,
  post_id    TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  author_id  TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_feed_comments_post ON feed_comments (post_id, created_at);

CREATE TABLE feed_reactions (
  post_id    TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  emoji      TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, user_id, emoji)
);

-- Storico dell'aura per utente (grafici, record, andamento settimanale delle classifiche).
CREATE TABLE aura_ledger (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  post_id          TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  delta            TEXT NOT NULL,
  total_after      TEXT NOT NULL,
  total_after_sort REAL NOT NULL,
  created_at       INTEGER NOT NULL
);
CREATE UNIQUE INDEX aura_ledger_post_uq ON aura_ledger (post_id);
CREATE INDEX idx_aura_ledger_user ON aura_ledger (user_id, created_at);

-- Un'unica tabella per tutte le notifiche (post e amicizie).
CREATE TABLE user_notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type       TEXT NOT NULL CHECK (type IN ('post_about_you', 'vote_needed', 'vote_closed', 'friend_request', 'friend_accepted')),
  post_id    TEXT REFERENCES feed_posts (id) ON DELETE CASCADE,
  actor_id   TEXT REFERENCES users (id) ON DELETE CASCADE,
  read_at    INTEGER,
  pushed_at  INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_user_notifications_user ON user_notifications (user_id, created_at DESC);
CREATE INDEX idx_user_notifications_unpushed ON user_notifications (created_at) WHERE pushed_at IS NULL;

-- ── Copia dei dati esistenti ──────────────────────────────────────────────────────────

-- Post: aventi diritto = quelli del vecchio gruppo (membri presenti alla pubblicazione, escluso l'interessato).
INSERT INTO feed_posts (id, author_id, target_user_id, body, image_key, proposed_value, status, created_at, closes_at, closed_at,
                        eligible_count, result_avg, result_voters, result_min, result_max, vote_rev, legacy_group_id)
SELECT p.id, p.author_id, p.target_user_id, p.body, p.image_key, p.proposed_value, p.status, p.created_at, p.closes_at, p.closed_at,
       COALESCE(p.eligible_count, (SELECT COUNT(*) FROM group_members gm
                                    WHERE gm.group_id = p.group_id AND gm.user_id <> p.target_user_id AND gm.joined_at <= p.created_at)),
       p.result_avg, p.result_voters, p.result_min, p.result_max, p.vote_rev, p.group_id
  FROM posts p;

INSERT OR IGNORE INTO feed_post_voters (post_id, user_id)
SELECT p.id, gm.user_id
  FROM posts p JOIN group_members gm ON gm.group_id = p.group_id
 WHERE gm.user_id <> p.target_user_id AND gm.joined_at <= p.created_at;
-- anche chi ha già votato e nel frattempo è uscito dal gruppo
INSERT OR IGNORE INTO feed_post_voters (post_id, user_id) SELECT post_id, user_id FROM votes;

INSERT INTO feed_votes (post_id, user_id, value, created_at, updated_at) SELECT post_id, user_id, value, created_at, updated_at FROM votes;
INSERT INTO feed_comments (id, post_id, author_id, body, created_at) SELECT id, post_id, author_id, body, created_at FROM comments;
INSERT INTO feed_reactions (post_id, user_id, emoji, created_at) SELECT post_id, user_id, emoji, created_at FROM reactions;

-- Storico unico: le variazioni di tutti i gruppi, con il totale ricalcolato in ordine di tempo per utente.
INSERT INTO aura_ledger (id, user_id, post_id, delta, total_after, total_after_sort, created_at)
SELECT h.id, h.user_id, h.post_id, h.delta,
       CAST(SUM(CAST(h.delta AS INTEGER)) OVER w AS TEXT),
       CAST(SUM(CAST(h.delta AS INTEGER)) OVER w AS REAL),
       h.created_at
  FROM aura_history h
WINDOW w AS (PARTITION BY h.user_id ORDER BY h.created_at, h.id ROWS UNBOUNDED PRECEDING);

-- Aura totale = somma delle variazioni (uguale alla somma delle aure per gruppo).
UPDATE users SET
  aura = COALESCE((SELECT CAST(SUM(CAST(l.delta AS INTEGER)) AS TEXT) FROM aura_ledger l WHERE l.user_id = users.id), '0'),
  aura_sort = COALESCE((SELECT CAST(SUM(CAST(l.delta AS INTEGER)) AS REAL) FROM aura_ledger l WHERE l.user_id = users.id), 0);

-- Notifiche: già inviate come push, quindi pushed_at valorizzato (niente push doppie).
INSERT INTO user_notifications (id, user_id, type, post_id, actor_id, read_at, pushed_at, created_at)
SELECT n.id, n.user_id, n.type, n.post_id, n.actor_id, n.read_at, COALESCE(n.pushed_at, n.created_at), n.created_at
  FROM notifications n
 WHERE n.post_id IS NULL OR n.post_id IN (SELECT id FROM feed_posts);
INSERT INTO user_notifications (id, user_id, type, post_id, actor_id, read_at, pushed_at, created_at)
SELECT f.id, f.user_id, f.type, NULL, f.actor_id, f.read_at, COALESCE(f.pushed_at, f.created_at), f.created_at
  FROM friend_notifications f;
