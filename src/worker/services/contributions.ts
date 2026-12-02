// Aura data direttamente dagli amici: ogni amico della persona ha una sola «aggiunta» per post
// (feed_votes.value) e può cambiarla o toglierla. L'aura della persona si sposta subito della differenza.
//
// Garanzie:
// - ATOMICITÀ: aura della persona, storico (aura_events) e «applied» cambiano insieme in un db.batch() (transazione).
// - NIENTE DOPPIONI: applied dice quanto dell'aggiunta è già nell'aura. Il batch parte con delle guardie
//   (aggiunta e aura uguali a quelle lette): se qualcosa è cambiato nel frattempo D1 annulla tutto e si riprova.

import { auraSortKey } from "../../shared/aura";

const MAX_ATTEMPTS = 6;

/** Statement che annulla il batch se `condition` (SQL booleano) è falsa al momento dell'esecuzione. */
export function guard(db: D1Database, condition: string, ...binds: unknown[]) {
  return db.prepare(`INSERT INTO batch_guard (ok) SELECT NULL WHERE NOT (${condition})`).bind(...binds);
}

export function isGuardFailure(err: unknown) {
  return String(err).includes("batch_guard");
}

/**
 * Porta nell'aura della persona l'aggiunta di `userId` sul post (value − applied).
 * Si può chiamare quante volte si vuole, anche in parallelo: ogni differenza viene sommata una volta sola.
 * Un'aggiunta portata a "0" viene poi cancellata.
 */
export async function applyContribution(db: D1Database, postId: string, userId: string, now = Date.now()) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const row = await db
      .prepare(
        `SELECT v.value, v.applied, p.target_user_id, p.status, p.archived_at, u.aura
           FROM feed_votes v JOIN feed_posts p ON p.id = v.post_id JOIN users u ON u.id = p.target_user_id
          WHERE v.post_id = ? AND v.user_id = ?`,
      )
      .bind(postId, userId)
      .first<{ value: string; applied: string | null; target_user_id: string; status: string; archived_at: number | null; aura: string }>();
    // I post vecchi (votazioni chiuse) e quelli di prima dell'azzeramento non toccano più l'aura.
    if (!row || row.status !== "open" || row.archived_at !== null) return;
    const delta = BigInt(row.value) - BigInt(row.applied ?? "0");
    const stmts: D1PreparedStatement[] = [
      guard(db, "EXISTS (SELECT 1 FROM feed_votes WHERE post_id = ? AND user_id = ? AND value = ? AND applied IS ?)", postId, userId, row.value, row.applied),
    ];
    if (delta !== 0n) {
      const total = BigInt(row.aura) + delta;
      stmts.push(
        guard(db, "EXISTS (SELECT 1 FROM users WHERE id = ? AND aura = ?)", row.target_user_id, row.aura),
        db.prepare("UPDATE users SET aura = ?, aura_sort = ? WHERE id = ?").bind(total.toString(), auraSortKey(total), row.target_user_id),
        db
          .prepare(
            `INSERT INTO aura_events (id, user_id, post_id, actor_id, delta, total_after, total_after_sort, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), row.target_user_id, postId, userId, delta.toString(), total.toString(), auraSortKey(total), now),
      );
    }
    stmts.push(
      row.value === "0"
        ? db.prepare("DELETE FROM feed_votes WHERE post_id = ? AND user_id = ?").bind(postId, userId)
        : db.prepare("UPDATE feed_votes SET applied = value WHERE post_id = ? AND user_id = ?").bind(postId, userId),
    );
    if (delta === 0n && row.value !== "0" && row.applied === row.value) return;
    try {
      await db.batch(stmts);
      return;
    } catch (err) {
      if (!isGuardFailure(err)) throw err;
    }
  }
  throw new Error(`Impossibile aggiornare l'aura del post ${postId} dopo ${MAX_ATTEMPTS} tentativi`);
}

/** Riallinea le aggiunte non ancora sommate (per es. i voti dei post vecchi ancora aperti). Lo esegue il cron. */
export async function applyPendingContributions(db: D1Database, limit = 300) {
  const { results } = await db
    .prepare(
      `SELECT v.post_id, v.user_id FROM feed_votes v JOIN feed_posts p ON p.id = v.post_id
        WHERE p.status = 'open' AND p.archived_at IS NULL AND v.applied IS NOT v.value
        ORDER BY v.updated_at LIMIT ?`,
    )
    .bind(limit)
    .all<{ post_id: string; user_id: string }>();
  for (const r of results) await applyContribution(db, r.post_id, r.user_id);
  return results.length;
}
