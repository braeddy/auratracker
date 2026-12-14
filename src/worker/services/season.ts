// Stagioni dell'aura (dalla 2.27.0): l'anno è diviso in 4 e ogni stagione finisce a mezzanotte italiana
// del 1° gennaio, aprile, luglio e ottobre (src/shared/seasons.ts).
//
// Alla fine, il cron (ogni 5 minuti) chiude la stagione in un solo batch atomico:
//   - salva l'aura di tutti in season_results;
//   - segna i post della stagione (season_closed_at): si vedono ancora, ma l'aura non si dà più;
//   - apre la stagione nuova e rimette l'aura di tutti a 0.
// Poi, anche in più giri, calcola fasce, posizioni tra amici e bilanci (recap) e manda una push a chi ha giocato.

import { compareAura } from "../../shared/aura";
import { assignTiers, parseSeasonKey, seasonAt, seasonEmoji, seasonEnd, seasonKeyString, seasonName, type SeasonKey } from "../../shared/seasons";
import type { SeasonInfo } from "../../shared/types";
import { applyPendingContributions, guard, isGuardFailure } from "./contributions";
import { sendToUser } from "./push";

/**
 * Inizio della stagione corrente (l'ultima riga di aura_seasons; la prima è l'azzeramento della 0010).
 * Storico, record e andamento delle classifiche contano solo i movimenti da qui in poi.
 */
export async function seasonStart(db: D1Database): Promise<number> {
  const row = await db.prepare("SELECT MAX(started_at) AS t FROM aura_seasons").first<{ t: number | null }>();
  return row?.t ?? 0;
}

export interface SeasonRow {
  id: number;
  started_at: number;
  quarter: string | null;
  ends_at: number | null;
  closed_at: number | null;
}

export function seasonInfo(r: SeasonRow): SeasonInfo {
  const key = parseSeasonKey(r.quarter);
  return {
    id: r.id,
    key: key ? seasonKeyString(key) : null,
    name: key ? seasonName(key) : "Prima stagione",
    emoji: key ? seasonEmoji(key) : "✨",
    startedAt: r.started_at,
    endsAt: r.ends_at,
  };
}

const SEASON_COLS = "id, started_at, quarter, ends_at, closed_at";

/** La stagione in corso. Se manca il trimestre (database vuoto o vecchio) lo assegna adesso. */
export async function currentSeason(db: D1Database, now = Date.now()): Promise<SeasonRow> {
  let row = await db.prepare(`SELECT ${SEASON_COLS} FROM aura_seasons ORDER BY id DESC LIMIT 1`).first<SeasonRow>();
  if (row && row.quarter !== null && row.ends_at !== null) return row;
  const key = seasonAt(now);
  if (!row) {
    await db
      .prepare("INSERT INTO aura_seasons (started_at, quarter, ends_at) VALUES (0, ?, ?)")
      .bind(seasonKeyString(key), seasonEnd(key))
      .run();
  } else {
    await db
      .prepare("UPDATE aura_seasons SET quarter = ?, ends_at = ? WHERE id = ? AND quarter IS NULL")
      .bind(seasonKeyString(key), seasonEnd(key), row.id)
      .run();
  }
  row = await db.prepare(`SELECT ${SEASON_COLS} FROM aura_seasons ORDER BY id DESC LIMIT 1`).first<SeasonRow>();
  return row!;
}

/** L'ultima stagione finita (null finché non ne è finita nessuna). */
export async function lastClosedSeason(db: D1Database): Promise<SeasonRow | null> {
  return db.prepare(`SELECT ${SEASON_COLS} FROM aura_seasons WHERE closed_at IS NOT NULL ORDER BY id DESC LIMIT 1`).first<SeasonRow>();
}

/**
 * La stagione è scaduta ma il cron non l'ha ancora chiusa (al massimo qualche minuto): l'aura non si dà,
 * così nessuna aggiunta finisce a metà tra una stagione e l'altra.
 */
export async function seasonExpired(db: D1Database, now = Date.now()): Promise<boolean> {
  const row = await db
    .prepare("SELECT ends_at FROM aura_seasons WHERE closed_at IS NULL ORDER BY id DESC LIMIT 1")
    .first<{ ends_at: number | null }>();
  return row?.ends_at != null && now >= row.ends_at;
}

// ── Bilancio ─────────────────────────────────────────────────────────────────────────────────────────

/** Il bilancio salvato in season_results.recap (JSON): solo id e numeri; nomi e testi si leggono all'apertura. */
export interface SeasonRecapData {
  peak: string;
  low: string;
  /** [tempo, totale], al massimo HISTORY_POINTS punti. */
  history: [number, string][];
  moves: number;
  best: { postId: string; delta: string } | null;
  worst: { postId: string; delta: string } | null;
  topGiver: { userId: string; total: string } | null;
  topReceiver: { userId: string; total: string } | null;
  given: string;
  bestDay: { date: string; delta: string } | null;
  postsAbout: number;
  postsWritten: number;
}

const HISTORY_POINTS = 60;

/** Data italiana «2026-12-24» di un istante (il Worker ha i fusi orari di Intl). */
const italianDate = (t: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(new Date(t));

/** Riduce lo storico a `max` punti tenendo il primo, l'ultimo, il massimo e il minimo di ogni tratto. */
export function downsample(points: [number, string][], max = HISTORY_POINTS): [number, string][] {
  if (points.length <= max) return points;
  const out: [number, string][] = [];
  const buckets = Math.floor((max - 2) / 2);
  const size = (points.length - 2) / buckets;
  out.push(points[0]!);
  for (let b = 0; b < buckets; b++) {
    const slice = points.slice(1 + Math.floor(b * size), 1 + Math.floor((b + 1) * size));
    if (slice.length === 0) continue;
    let hi = slice[0]!;
    let lo = slice[0]!;
    for (const p of slice) {
      if (compareAura(p[1], hi[1]) > 0) hi = p;
      if (compareAura(p[1], lo[1]) < 0) lo = p;
    }
    if (hi === lo) out.push(hi);
    else out.push(...(hi[0] <= lo[0] ? [hi, lo] : [lo, hi]));
  }
  out.push(points[points.length - 1]!);
  return out;
}

function maxBy(m: Map<string, bigint>, positive: boolean): { id: string; total: bigint } | null {
  let best: { id: string; total: bigint } | null = null;
  for (const [id, total] of m) {
    if (positive ? total <= 0n : total >= 0n) continue;
    if (!best || (positive ? total > best.total : total < best.total)) best = { id, total };
  }
  return best;
}

interface EventRow {
  user_id: string;
  post_id: string;
  actor_id: string | null;
  delta: string;
  total_after: string;
  created_at: number;
}

/** Calcola fasce, posizioni tra amici e bilanci delle righe ancora senza recap. Idempotente. */
async function finalizeSeason(db: D1Database, season: SeasonRow, now: number): Promise<number> {
  const { results: todo } = await db
    .prepare("SELECT user_id, aura FROM season_results WHERE season_id = ? AND recap IS NULL")
    .bind(season.id)
    .all<{ user_id: string; aura: string }>();
  if (todo.length === 0) return 0;
  const from = season.started_at;
  const to = season.closed_at!;

  const [{ results: all }, { results: events }, { results: friends }, { results: posts }, { results: people }] = await Promise.all([
    db.prepare("SELECT user_id, aura FROM season_results WHERE season_id = ?").bind(season.id).all<{ user_id: string; aura: string }>(),
    db
      .prepare("SELECT user_id, post_id, actor_id, delta, total_after, created_at FROM aura_events WHERE created_at >= ? AND created_at < ? ORDER BY rowid")
      .bind(from, to)
      .all<EventRow>(),
    db.prepare("SELECT user_a, user_b FROM friendships WHERE status = 'accepted'").all<{ user_a: string; user_b: string }>(),
    db
      .prepare("SELECT id, author_id, target_user_id FROM feed_posts WHERE created_at >= ? AND created_at < ? AND hidden_at IS NULL AND awaiting_at IS NULL")
      .bind(from, to)
      .all<{ id: string; author_id: string; target_user_id: string }>(),
    db
      .prepare("SELECT pp.post_id, pp.user_id FROM feed_post_people pp JOIN feed_posts p ON p.id = pp.post_id WHERE p.created_at >= ? AND p.created_at < ? AND p.hidden_at IS NULL AND p.awaiting_at IS NULL")
      .bind(from, to)
      .all<{ post_id: string; user_id: string }>(),
  ]);

  const auraOf = new Map(all.map((r) => [r.user_id, r.aura]));
  const friendsOf = new Map<string, string[]>();
  for (const f of friends) {
    friendsOf.set(f.user_a, [...(friendsOf.get(f.user_a) ?? []), f.user_b]);
    friendsOf.set(f.user_b, [...(friendsOf.get(f.user_b) ?? []), f.user_a]);
  }
  const received = new Map<string, EventRow[]>();
  const givenBy = new Map<string, EventRow[]>();
  for (const e of events) {
    received.set(e.user_id, [...(received.get(e.user_id) ?? []), e]);
    if (e.actor_id && e.actor_id !== e.user_id) givenBy.set(e.actor_id, [...(givenBy.get(e.actor_id) ?? []), e]);
  }
  const written = new Map<string, number>();
  const about = new Map<string, number>();
  for (const p of posts) {
    written.set(p.author_id, (written.get(p.author_id) ?? 0) + 1);
    about.set(p.target_user_id, (about.get(p.target_user_id) ?? 0) + 1);
  }
  for (const p of people) about.set(p.user_id, (about.get(p.user_id) ?? 0) + 1);

  // Ha giocato chi ha ricevuto o dato aura, scritto un post o c'era dentro. Le fasce (dalla 2.28.0 a percentili)
  // si calcolano tra loro, su tutta la stagione: uguali in ogni giro, anche se i bilanci si fanno a gruppi.
  const played = (id: string) => received.has(id) || givenBy.has(id) || about.has(id) || written.has(id);
  const tiers = assignTiers(all.filter((r) => played(r.user_id)).map((r) => ({ id: r.user_id, aura: r.aura })));

  const stmts: D1PreparedStatement[] = [];
  for (const r of todo) {
    // Posizione tra te e i tuoi amici di adesso, con l'aura di fine stagione.
    const circle = (friendsOf.get(r.user_id) ?? []).filter((id) => auraOf.has(id));
    const rank = 1 + circle.filter((id) => compareAura(auraOf.get(id)!, r.aura) > 0).length;

    const mine = received.get(r.user_id) ?? [];
    let peak = 0n;
    let low = 0n;
    const perPost = new Map<string, bigint>();
    const perGiver = new Map<string, bigint>();
    const perDay = new Map<string, bigint>();
    for (const e of mine) {
      const total = BigInt(e.total_after);
      if (total > peak) peak = total;
      if (total < low) low = total;
      const d = BigInt(e.delta);
      perPost.set(e.post_id, (perPost.get(e.post_id) ?? 0n) + d);
      if (e.actor_id && e.actor_id !== r.user_id) perGiver.set(e.actor_id, (perGiver.get(e.actor_id) ?? 0n) + d);
      const day = italianDate(e.created_at);
      perDay.set(day, (perDay.get(day) ?? 0n) + d);
    }
    const perReceiver = new Map<string, bigint>();
    let given = 0n;
    for (const e of givenBy.get(r.user_id) ?? []) {
      const d = BigInt(e.delta);
      given += d;
      perReceiver.set(e.user_id, (perReceiver.get(e.user_id) ?? 0n) + d);
    }
    const best = maxBy(perPost, true);
    const worst = maxBy(perPost, false);
    const giver = maxBy(perGiver, true);
    const receiver = maxBy(perReceiver, true);
    const day = maxBy(perDay, true);
    const history: [number, string][] = [[from, "0"], ...mine.map((e): [number, string] => [e.created_at, e.total_after])];
    const recap: SeasonRecapData = {
      peak: peak.toString(),
      low: low.toString(),
      history: downsample(history),
      moves: mine.length,
      best: best && { postId: best.id, delta: best.total.toString() },
      worst: worst && { postId: worst.id, delta: worst.total.toString() },
      topGiver: giver && { userId: giver.id, total: giver.total.toString() },
      topReceiver: receiver && { userId: receiver.id, total: receiver.total.toString() },
      given: given.toString(),
      bestDay: day && { date: day.id, delta: day.total.toString() },
      postsAbout: about.get(r.user_id) ?? 0,
      postsWritten: written.get(r.user_id) ?? 0,
    };
    // Chi non ha giocato (niente aura, niente post) non riceve né banner né push.
    stmts.push(
      db
        .prepare(
          `UPDATE season_results SET tier = ?, friends_rank = ?, friends_count = ?, recap = ?,
                  seen_at = CASE WHEN ? THEN seen_at ELSE ? END, notified_at = CASE WHEN ? THEN notified_at ELSE ? END
            WHERE season_id = ? AND user_id = ? AND recap IS NULL`,
        )
        .bind(tiers.get(r.user_id) ?? null, rank, circle.length + 1, JSON.stringify(recap), played(r.user_id) ? 1 : 0, now, played(r.user_id) ? 1 : 0, now, season.id, r.user_id),
    );
  }
  for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
  return todo.length;
}

/** Push «la stagione è finita» a chi ha giocato, una volta sola (reclamata in modo atomico), poche per giro. */
async function notifySeason(env: Env, season: SeasonRow, now: number, limit = 20): Promise<number> {
  const { results } = await env.DB
    .prepare(
      `UPDATE season_results SET notified_at = ?
        WHERE season_id = ? AND user_id IN (SELECT user_id FROM season_results WHERE season_id = ? AND recap IS NOT NULL AND notified_at IS NULL LIMIT ?)
          AND notified_at IS NULL
       RETURNING user_id`,
    )
    .bind(now, season.id, season.id, limit)
    .all<{ user_id: string }>();
  const info = seasonInfo(season);
  await Promise.allSettled(
    results.map((r) =>
      sendToUser(env, r.user_id, {
        title: `${info.emoji} ${info.name} è finita!`,
        body: "Guarda com'è andata: la tua aura, i tuoi momenti migliori e il premio della stagione.",
        url: `/stagione/${season.id}`,
        tag: `stagione-${season.id}`,
      }),
    ),
  );
  return results.length;
}

/**
 * Chiamata dal cron ogni 5 minuti: chiude la stagione scaduta e completa bilanci e notifiche.
 * Restituisce l'id della stagione chiusa adesso, o null.
 */
export async function runSeasons(env: Env, now = Date.now()): Promise<number | null> {
  const db = env.DB;
  const current = await currentSeason(db, now);
  let closedNow: number | null = null;
  if (current.ends_at !== null && now >= current.ends_at && current.closed_at === null) {
    // Prima si sommano le aggiunte rimaste indietro, così entrano nella stagione giusta.
    await applyPendingContributions(db);
    const next: SeasonKey = seasonAt(now);
    try {
      await db.batch([
        guard(db, "(SELECT closed_at FROM aura_seasons WHERE id = ?) IS NULL", current.id),
        db.prepare("UPDATE aura_seasons SET closed_at = ? WHERE id = ?").bind(now, current.id),
        db.prepare("UPDATE feed_posts SET season_closed_at = ? WHERE season_closed_at IS NULL").bind(now),
        db
          .prepare("INSERT INTO season_results (season_id, user_id, aura, aura_sort, created_at) SELECT ?, id, aura, aura_sort, ? FROM users")
          .bind(current.id, now),
        db
          .prepare("INSERT INTO aura_seasons (started_at, quarter, ends_at) VALUES (?, ?, ?)")
          .bind(now, seasonKeyString(next), seasonEnd(next)),
        db.prepare("UPDATE users SET aura = '0', aura_sort = 0"),
      ]);
      closedNow = current.id;
    } catch (err) {
      // Un altro giro del cron l'ha già chiusa.
      if (!isGuardFailure(err)) throw err;
    }
  }
  const last = await lastClosedSeason(db);
  if (last) {
    await finalizeSeason(db, last, now);
    await notifySeason(env, last, now);
  }
  return closedNow;
}
