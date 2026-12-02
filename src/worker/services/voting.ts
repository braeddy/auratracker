// Chiusura delle votazioni e calcolo dell'aura.
//
// Garanzie:
// - ATOMICITÀ: tutti gli effetti di una chiusura (stato del post, risultato, aura del membro,
//   storico, notifiche) stanno in un unico db.batch(), che D1 esegue come transazione.
// - IDEMPOTENZA: il batch inizia con delle "guardie" (vedi tabella batch_guard nella migrazione):
//   se il post non è più aperto, se i voti sono cambiati dopo la lettura o se l'aura del membro è
//   cambiata nel frattempo, la guardia viola un vincolo e D1 annulla TUTTO il batch.
//   In più aura_history ha UNIQUE(post_id). Così cron e richieste utente concorrenti non possono
//   assegnare l'aura di un post due volte; chi perde la gara rilegge e trova il post già chiuso.

import { auraSortKey, voteStats } from "../../shared/aura";
import { notificationStmts } from "./notifications";

export const VOTING_WINDOW_MS = 24 * 60 * 60 * 1000;
export const QUORUM = 2;
const MAX_ATTEMPTS = 5;

interface OpenPostRow {
  id: string;
  group_id: string;
  author_id: string;
  target_user_id: string;
  status: string;
  created_at: number;
  closes_at: number;
}

export type CloseOutcome = "closed" | "invalid" | "not_due" | "already_closed" | "missing";

/** SQL: numero di aventi diritto al voto (membri iscritti prima del post, escluso il destinatario). */
export const ELIGIBLE_SQL = `(SELECT COUNT(*) FROM group_members gm
  WHERE gm.group_id = p.group_id AND gm.user_id <> p.target_user_id AND gm.joined_at <= p.created_at)`;

/** Statement che annulla il batch se `condition` (SQL booleano) è falsa al momento dell'esecuzione. */
export function guard(db: D1Database, condition: string, ...binds: unknown[]) {
  return db.prepare(`INSERT INTO batch_guard (ok) SELECT NULL WHERE NOT (${condition})`).bind(...binds);
}

function isGuardFailure(err: unknown) {
  const msg = String(err);
  return msg.includes("batch_guard") || msg.includes("UNIQUE constraint failed: aura_history");
}

/**
 * Chiude il post se è dovuto (24 ore passate oppure hanno votato tutti gli aventi diritto).
 * Si può chiamare quante volte si vuole e in concorrenza: l'effetto avviene al massimo una volta.
 */
export async function closePostIfDue(db: D1Database, postId: string, now = Date.now()): Promise<CloseOutcome> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const post = await db
      .prepare(
        `SELECT p.id, p.group_id, p.author_id, p.target_user_id, p.status, p.created_at, p.closes_at, p.vote_rev, ${ELIGIBLE_SQL} AS eligible
           FROM posts p WHERE p.id = ?`,
      )
      .bind(postId)
      .first<OpenPostRow & { eligible: number; vote_rev: number }>();
    if (!post) return "missing";
    if (post.status !== "open") return "already_closed";

    const { results: votes } = await db
      .prepare("SELECT value, updated_at FROM votes WHERE post_id = ?")
      .bind(postId)
      .all<{ value: string; updated_at: number }>();

    const everyoneVoted = post.eligible > 0 && votes.length >= post.eligible;
    if (now < post.closes_at && !everyoneVoted) return "not_due";

    const maxUpdated = votes.reduce((m, v) => Math.max(m, v.updated_at), 0);
    const stmts: D1PreparedStatement[] = [
      // Post ancora aperto e nessun voto aggiunto o modificato dopo la lettura (vote_rev).
      guard(db, "EXISTS (SELECT 1 FROM posts WHERE id = ? AND status = 'open' AND vote_rev = ?)", postId, post.vote_rev),
      guard(
        db,
        "(SELECT COUNT(*) FROM votes WHERE post_id = ?1) = ?2 AND COALESCE((SELECT MAX(updated_at) FROM votes WHERE post_id = ?1), 0) = ?3",
        postId,
        votes.length,
        maxUpdated,
      ),
    ];

    let outcome: CloseOutcome;
    const member =
      votes.length >= QUORUM
        ? await db
            .prepare("SELECT aura FROM group_members WHERE group_id = ? AND user_id = ?")
            .bind(post.group_id, post.target_user_id)
            .first<{ aura: string }>()
        : null;

    if (votes.length < QUORUM || !member) {
      // Quorum non raggiunto (o destinatario non più nel gruppo): post non valido, nessuna aura.
      outcome = "invalid";
      stmts.push(
        db
          .prepare(
            `UPDATE posts SET status = 'invalid', closed_at = ?, eligible_count = ?, result_voters = ?
              WHERE id = ? AND status = 'open'`,
          )
          .bind(now, post.eligible, votes.length, postId),
      );
    } else {
      outcome = "closed";
      const stats = voteStats(votes.map((v) => BigInt(v.value)));
      const newAura = BigInt(member.aura) + stats.avg;
      stmts.push(
        guard(db, "EXISTS (SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ? AND aura = ?)", post.group_id, post.target_user_id, member.aura),
        db
          .prepare(
            `UPDATE posts SET status = 'closed', closed_at = ?, eligible_count = ?, result_avg = ?, result_voters = ?,
                    result_min = ?, result_max = ?
              WHERE id = ? AND status = 'open'`,
          )
          .bind(now, post.eligible, stats.avg.toString(), stats.count, stats.min.toString(), stats.max.toString(), postId),
        db
          .prepare("UPDATE group_members SET aura = ?, aura_sort = ? WHERE group_id = ? AND user_id = ?")
          .bind(newAura.toString(), auraSortKey(newAura), post.group_id, post.target_user_id),
        db
          .prepare(
            `INSERT INTO aura_history (id, group_id, user_id, post_id, delta, total_after, total_after_sort, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), post.group_id, post.target_user_id, postId, stats.avg.toString(), newAura.toString(), auraSortKey(newAura), now),
      );
    }

    // Notifica "votazione chiusa" al destinatario e all'autore.
    const recipients = new Set([post.target_user_id, post.author_id]);
    stmts.push(
      ...notificationStmts(
        db,
        [...recipients].map((userId) => ({ userId, type: "vote_closed", groupId: post.group_id, postId, actorId: null })),
        now,
      ),
    );

    try {
      await db.batch(stmts);
      return outcome;
    } catch (err) {
      if (!isGuardFailure(err)) throw err;
      // Qualcosa è cambiato tra lettura e scrittura (altra chiusura, nuovo voto, aura aggiornata): si riprova.
    }
  }
  throw new Error(`Impossibile chiudere il post ${postId} dopo ${MAX_ATTEMPTS} tentativi`);
}

/** Chiude i post scaduti: tutti (cron) o quelli di un gruppo (chiusura "pigra" all'apertura del feed). */
export async function closeExpiredPosts(db: D1Database, opts: { groupId?: string; now?: number; limit?: number } = {}) {
  const now = opts.now ?? Date.now();
  const limit = opts.limit ?? 200;
  const { results } = opts.groupId
    ? await db
        .prepare("SELECT id FROM posts WHERE group_id = ? AND status = 'open' AND closes_at <= ? ORDER BY closes_at LIMIT ?")
        .bind(opts.groupId, now, limit)
        .all<{ id: string }>()
    : await db
        .prepare("SELECT id FROM posts WHERE status = 'open' AND closes_at <= ? ORDER BY closes_at LIMIT ?")
        .bind(now, limit)
        .all<{ id: string }>();
  let closed = 0;
  for (const { id } of results) {
    const r = await closePostIfDue(db, id, now);
    if (r === "closed" || r === "invalid") closed++;
  }
  return { checked: results.length, closed };
}
