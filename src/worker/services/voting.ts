// Chiusura delle votazioni e calcolo dell'aura.
//
// Garanzie:
// - ATOMICITÀ: tutti gli effetti di una chiusura (stato del post, risultato, aura dell'utente,
//   storico, notifiche) stanno in un unico db.batch(), che D1 esegue come transazione.
// - IDEMPOTENZA: il batch inizia con delle "guardie" (vedi tabella batch_guard): se il post non è più
//   aperto, se i voti sono cambiati dopo la lettura (vote_rev) o se l'aura dell'utente è cambiata nel
//   frattempo, la guardia viola un vincolo e D1 annulla TUTTO il batch. In più aura_ledger ha UNIQUE(post_id).
//   Così cron e richieste concorrenti non possono assegnare l'aura di un post due volte.
//
// Aventi diritto: salvati alla creazione del post in feed_post_voters (eligible_count = quanti sono).

import { auraSortKey, voteStats } from "../../shared/aura";
import { notificationStmts } from "./notifications";

export const VOTING_WINDOW_MS = 24 * 60 * 60 * 1000;
export const QUORUM = 2;
const MAX_ATTEMPTS = 5;

export type CloseOutcome = "closed" | "invalid" | "not_due" | "already_closed" | "missing";

/** Statement che annulla il batch se `condition` (SQL booleano) è falsa al momento dell'esecuzione. */
export function guard(db: D1Database, condition: string, ...binds: unknown[]) {
  return db.prepare(`INSERT INTO batch_guard (ok) SELECT NULL WHERE NOT (${condition})`).bind(...binds);
}

export function isGuardFailure(err: unknown) {
  const msg = String(err);
  return msg.includes("batch_guard") || msg.includes("UNIQUE constraint failed: aura_ledger");
}

/**
 * Chiude il post se è dovuto (24 ore passate oppure hanno votato tutti gli aventi diritto).
 * Si può chiamare quante volte si vuole e in concorrenza: l'effetto avviene al massimo una volta.
 */
export async function closePostIfDue(db: D1Database, postId: string, now = Date.now()): Promise<CloseOutcome> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const post = await db
      .prepare("SELECT id, author_id, target_user_id, status, closes_at, eligible_count, vote_rev FROM feed_posts WHERE id = ?")
      .bind(postId)
      .first<{ id: string; author_id: string; target_user_id: string; status: string; closes_at: number; eligible_count: number; vote_rev: number }>();
    if (!post) return "missing";
    if (post.status !== "open") return "already_closed";

    const { results: votes } = await db.prepare("SELECT value FROM feed_votes WHERE post_id = ?").bind(postId).all<{ value: string }>();
    const everyoneVoted = post.eligible_count > 0 && votes.length >= post.eligible_count;
    if (now < post.closes_at && !everyoneVoted) return "not_due";

    const stmts: D1PreparedStatement[] = [
      // Post ancora aperto e nessun voto aggiunto o modificato dopo la lettura.
      guard(db, "EXISTS (SELECT 1 FROM feed_posts WHERE id = ? AND status = 'open' AND vote_rev = ?)", postId, post.vote_rev),
      guard(db, "(SELECT COUNT(*) FROM feed_votes WHERE post_id = ?) = ?", postId, votes.length),
    ];

    let outcome: CloseOutcome;
    const target =
      votes.length >= QUORUM ? await db.prepare("SELECT aura FROM users WHERE id = ?").bind(post.target_user_id).first<{ aura: string }>() : null;

    if (votes.length < QUORUM || !target) {
      // Quorum non raggiunto: post non valido, nessuna aura.
      outcome = "invalid";
      stmts.push(
        db
          .prepare("UPDATE feed_posts SET status = 'invalid', closed_at = ?, result_voters = ? WHERE id = ? AND status = 'open'")
          .bind(now, votes.length, postId),
      );
    } else {
      outcome = "closed";
      const stats = voteStats(votes.map((v) => BigInt(v.value)));
      const newAura = BigInt(target.aura) + stats.avg;
      stmts.push(
        // L'aura dell'utente non è cambiata dopo la lettura (altre chiusure in contemporanea).
        guard(db, "EXISTS (SELECT 1 FROM users WHERE id = ? AND aura = ?)", post.target_user_id, target.aura),
        db
          .prepare(
            `UPDATE feed_posts SET status = 'closed', closed_at = ?, result_avg = ?, result_voters = ?, result_min = ?, result_max = ?
              WHERE id = ? AND status = 'open'`,
          )
          .bind(now, stats.avg.toString(), stats.count, stats.min.toString(), stats.max.toString(), postId),
        db.prepare("UPDATE users SET aura = ?, aura_sort = ? WHERE id = ?").bind(newAura.toString(), auraSortKey(newAura), post.target_user_id),
        db
          .prepare(
            `INSERT INTO aura_ledger (id, user_id, post_id, delta, total_after, total_after_sort, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), post.target_user_id, postId, stats.avg.toString(), newAura.toString(), auraSortKey(newAura), now),
      );
    }

    // «Votazione chiusa» alla persona interessata e all'autore.
    const recipients = new Set([post.target_user_id, post.author_id]);
    stmts.push(...notificationStmts(db, [...recipients].map((userId) => ({ userId, type: "vote_closed" as const, postId, actorId: null })), now));

    try {
      await db.batch(stmts);
      return outcome;
    } catch (err) {
      if (!isGuardFailure(err)) throw err;
      // Qualcosa è cambiato tra lettura e scrittura: si riprova.
    }
  }
  throw new Error(`Impossibile chiudere il post ${postId} dopo ${MAX_ATTEMPTS} tentativi`);
}

/** Chiude i post scaduti (cron), oppure solo quelli indicati (chiusura "pigra" quando si apre il feed). */
export async function closeExpiredPosts(db: D1Database, opts: { ids?: string[]; now?: number; limit?: number } = {}) {
  const now = opts.now ?? Date.now();
  const limit = opts.limit ?? 200;
  let ids: string[];
  if (opts.ids) {
    ids = opts.ids;
  } else {
    const { results } = await db
      // scaduti, oppure con i voti di tutti gli aventi diritto (es. dopo un ricalcolo degli aventi diritto)
      .prepare(
        `SELECT id FROM feed_posts p WHERE status = 'open'
            AND (closes_at <= ?1 OR (eligible_count > 0 AND (SELECT COUNT(*) FROM feed_votes v WHERE v.post_id = p.id) >= eligible_count))
          ORDER BY closes_at LIMIT ?2`,
      )
      .bind(now, limit)
      .all<{ id: string }>();
    ids = results.map((r) => r.id);
  }
  let closed = 0;
  for (const id of ids) {
    const r = await closePostIfDue(db, id, now);
    if (r === "closed" || r === "invalid") closed++;
  }
  return { checked: ids.length, closed };
}
