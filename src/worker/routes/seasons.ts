// Stagioni (dalla 2.27.0): stagione in corso e bilancio di fine stagione (lo vede solo chi l'ha ricevuto).

import { Hono } from "hono";
import { FINAL_WEEK_MS, type SeasonTier } from "../../shared/seasons";
import type { RecapPost, SeasonRecap, SeasonStatus, UserPublic } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { blockDirection } from "../services/friends";
import { VISIBLE_SQL } from "../services/posts";
import { mediaTypeOfKey } from "../services/uploads";
import { currentSeason, seasonInfo, type SeasonRecapData, type SeasonRow } from "../services/season";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

export const seasonRoutes = new Hono<AppEnv>();

/** GET /api/seasons/current: la stagione in corso e il bilancio non ancora aperto, se c'è. */
seasonRoutes.get("/current", async (c) => {
  const now = Date.now();
  const db = c.env.DB;
  const [season, unseen] = await Promise.all([
    currentSeason(db, now),
    db
      .prepare(
        `SELECT s.id, s.started_at, s.quarter, s.ends_at, s.closed_at
           FROM season_results sr JOIN aura_seasons s ON s.id = sr.season_id
          WHERE sr.user_id = ? AND sr.recap IS NOT NULL AND sr.seen_at IS NULL
          ORDER BY s.id DESC LIMIT 1`,
      )
      .bind(c.get("user").id)
      .first<SeasonRow>(),
  ]);
  const body: SeasonStatus = {
    season: seasonInfo(season),
    finalWeek: season.ends_at !== null && season.ends_at - now <= FINAL_WEEK_MS,
    unseenRecap: unseen ? seasonInfo(unseen) : null,
  };
  return c.json(body);
});

const seasonId = (raw: string) => {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError("NOT_FOUND", "Stagione non trovata.");
  return id;
};

/** GET /api/seasons/:id/recap: il tuo bilancio. Quelli degli altri non esistono (404). */
seasonRoutes.get("/:id/recap", async (c) => {
  const me = c.get("user");
  const db = c.env.DB;
  const row = await db
    .prepare(
      `SELECT s.id, s.started_at, s.quarter, s.ends_at, s.closed_at, sr.aura, sr.tier, sr.friends_rank, sr.friends_count, sr.recap
         FROM season_results sr JOIN aura_seasons s ON s.id = sr.season_id
        WHERE sr.season_id = ? AND sr.user_id = ? AND sr.recap IS NOT NULL`,
    )
    .bind(seasonId(c.req.param("id")), me.id)
    .first<SeasonRow & { aura: string; tier: SeasonTier | null; friends_rank: number; friends_count: number; recap: string }>();
  if (!row) throw new ApiError("NOT_FOUND", "Bilancio non trovato.");
  const data = JSON.parse(row.recap) as SeasonRecapData;

  // Persone: chi è stato eliminato o ti ha bloccato non compare.
  const person = async (id: string | undefined): Promise<UserPublic | null> => {
    if (!id) return null;
    const u = await db.prepare("SELECT id, username, display_name, avatar_key, verified_at FROM users WHERE id = ?").bind(id).first<UserRow>();
    if (!u || (await blockDirection(db, me.id, id)) === "theirs") return null;
    return toUserPublic(u);
  };
  // Post: testo e foto solo se lo puoi ancora vedere; altrimenti resta il numero.
  const post = async (p: { postId: string; delta: string } | null): Promise<RecapPost | null> => {
    if (!p) return null;
    const r = await db
      .prepare(`SELECT p.body, p.image_key FROM feed_posts p WHERE p.id = ?2 AND ${VISIBLE_SQL} AND p.hidden_at IS NULL`)
      .bind(me.id, p.postId)
      .first<{ body: string; image_key: string | null }>();
    const isImage = mediaTypeOfKey(r?.image_key ?? null) === "image";
    return {
      postId: p.postId,
      delta: p.delta,
      preview: r ? (r.body.length > 140 ? `${r.body.slice(0, 139).trimEnd()}…` : r.body) : null,
      imageUrl: r && isImage ? `/api/files/${r.image_key}` : null,
    };
  };
  const [bestPost, worstPost, giver, receiver] = await Promise.all([
    post(data.best),
    post(data.worst),
    person(data.topGiver?.userId),
    person(data.topReceiver?.userId),
  ]);
  const recap: SeasonRecap = {
    season: seasonInfo(row),
    aura: row.aura,
    tier: row.tier,
    friendsRank: row.friends_rank,
    friendsCount: row.friends_count,
    peak: data.peak,
    low: data.low,
    history: data.history.map(([t, total]) => ({ t, total })),
    moves: data.moves,
    bestPost,
    worstPost,
    topGiver: giver && data.topGiver ? { user: giver, total: data.topGiver.total } : null,
    topReceiver: receiver && data.topReceiver ? { user: receiver, total: data.topReceiver.total } : null,
    given: data.given,
    bestDay: data.bestDay,
    postsAbout: data.postsAbout,
    postsWritten: data.postsWritten,
  };
  return c.json(recap);
});

/** POST /api/seasons/:id/recap/seen: il bilancio è stato aperto (sparisce il banner nella Home). */
seasonRoutes.post("/:id/recap/seen", async (c) => {
  await c.env.DB
    .prepare("UPDATE season_results SET seen_at = ? WHERE season_id = ? AND user_id = ? AND seen_at IS NULL")
    .bind(Date.now(), seasonId(c.req.param("id")), c.get("user").id)
    .run();
  return c.json({ ok: true });
});
