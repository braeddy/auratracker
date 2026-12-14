// Aura data direttamente dagli amici: ogni amico della persona ha una sola «aggiunta» per post
// (feed_votes.value) e può cambiarla o toglierla. L'aura della persona si sposta subito della differenza.
//
// Garanzie:
// - ATOMICITÀ: aura della persona, storico (aura_events) e «applied» cambiano insieme in un db.batch() (transazione).
// - NIENTE DOPPIONI: applied dice quanto dell'aggiunta è già nell'aura. Il batch parte con una guardia
//   (l'aggiunta è ancora quella letta): se è cambiata nel frattempo D1 annulla tutto e si riprova.
// - NIENTE CONFLITTI TRA AMICI: l'aura si somma dentro SQLite (aura = aura + delta), non con un confronto-e-scrivi
//   sul totale, quindi tante aggiunte in parallelo sulla stessa persona non si ostacolano. È esatto con gli interi
//   a 64 bit di SQLite: con il limite di ±1.000 per aggiunta un totale non si avvicina mai a 9,2 miliardi di miliardi.
// - ORDINE: lo storico si legge per rowid (ordine di scrittura), che è l'ordine in cui si sono formati i totali;
//   created_at può avere pari merito nello stesso millisecondo o essere di poco fuori ordine dopo un nuovo tentativo.

const MAX_ATTEMPTS = 8;
const pause = (attempt: number) => new Promise((r) => setTimeout(r, Math.random() * 10 * (attempt + 1)));

/** Statement che annulla il batch se `condition` (SQL booleano) è falsa al momento dell'esecuzione. */
export function guard(db: D1Database, condition: string, ...binds: unknown[]) {
  return db.prepare(`INSERT INTO batch_guard (ok) SELECT NULL WHERE NOT (${condition})`).bind(...binds);
}

/**
 * Il post non è stato chiuso dalla fine della stagione (dalla 2.27.0). Se la stagione si chiude tra la lettura
 * e il batch, il batch si annulla e al nuovo tentativo l'aggiunta non tocca più l'aura (la stagione nuova parte da 0).
 */
function seasonOpenGuard(db: D1Database, postId: string) {
  return guard(db, "NOT EXISTS (SELECT 1 FROM feed_posts WHERE id = ? AND season_closed_at IS NOT NULL)", postId);
}

export function isGuardFailure(err: unknown) {
  return String(err).includes("batch_guard");
}

/**
 * Porta nell'aura della persona l'aggiunta di `userId` sul post (value − applied).
 * Si può chiamare quante volte si vuole, anche in parallelo: ogni differenza viene sommata una volta sola.
 * Un'aggiunta portata a "0" viene poi cancellata.
 */
export async function applyContribution(db: D1Database, postId: string, userId: string, now = Date.now()): Promise<boolean> {
  const main = await applySingle(db, postId, userId, now);
  const shares = await applyShares(db, postId, userId, now);
  return main && shares;
}

/** Post con una persona sola: l'aggiunta va tutta a lei (feed_votes.value/applied). */
async function applySingle(db: D1Database, postId: string, userId: string, now: number): Promise<boolean> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const row = await db
      .prepare(
        `SELECT v.value, v.applied, p.target_user_id, p.status, p.archived_at, p.season_closed_at
           FROM feed_votes v JOIN feed_posts p ON p.id = v.post_id
          WHERE v.post_id = ? AND v.user_id = ?`,
      )
      .bind(postId, userId)
      .first<{ value: string; applied: string | null; target_user_id: string; status: string; archived_at: number | null; season_closed_at: number | null }>();
    // I post vecchi (votazioni chiuse), quelli di prima dell'azzeramento e quelli di una stagione finita
    // (dalla 2.27.0) non toccano più l'aura.
    if (!row || row.status !== "open" || row.archived_at !== null || row.season_closed_at !== null) return true;
    const delta = BigInt(row.value) - BigInt(row.applied ?? "0");
    const stmts: D1PreparedStatement[] = [
      guard(db, "EXISTS (SELECT 1 FROM feed_votes WHERE post_id = ? AND user_id = ? AND value = ? AND applied IS ?)", postId, userId, row.value, row.applied),
      seasonOpenGuard(db, postId),
    ];
    if (delta !== 0n) {
      stmts.push(
        // Nelle espressioni di SET «aura» è sempre il valore di prima: aura e aura_sort ricevono lo stesso totale.
        db
          .prepare(
            `UPDATE users SET aura = CAST(CAST(aura AS INTEGER) + ?1 AS TEXT), aura_sort = CAST(CAST(aura AS INTEGER) + ?1 AS REAL)
              WHERE id = ?2`,
          )
          .bind(delta.toString(), row.target_user_id),
        // Il totale dopo il movimento si legge subito dopo, nella stessa transazione.
        db
          .prepare(
            `INSERT INTO aura_events (id, user_id, post_id, actor_id, delta, total_after, total_after_sort, created_at)
             SELECT ?, id, ?, ?, ?, aura, aura_sort, ? FROM users WHERE id = ?`,
          )
          .bind(crypto.randomUUID(), postId, userId, delta.toString(), now, row.target_user_id),
      );
    }
    stmts.push(
      row.value === "0"
        ? db.prepare("DELETE FROM feed_votes WHERE post_id = ? AND user_id = ?").bind(postId, userId)
        : db.prepare("UPDATE feed_votes SET applied = value WHERE post_id = ? AND user_id = ?").bind(postId, userId),
    );
    if (delta === 0n && row.value !== "0" && row.applied === row.value) return true;
    try {
      await db.batch(stmts);
      return true;
    } catch (err) {
      if (!isGuardFailure(err)) throw err;
      await pause(attempt); // la stessa aggiunta è cambiata intanto (doppio tocco): si riprova poco dopo
    }
  }
  // Non si perde nulla: l'aggiunta è salvata e il cron la somma al prossimo giro.
  console.warn(`Aggiunta di aura sul post ${postId} rimandata al cron dopo ${MAX_ATTEMPTS} tentativi`);
  return false;
}

/**
 * Post con più persone (dalla 1.7.0): l'aggiunta arriva a ogni persona di cui chi la dà è amico,
 * una riga per persona in feed_vote_shares (value = quanto deve arrivare, applied = quanto è già arrivato).
 * Stesse garanzie di applySingle: tutte le persone cambiano insieme in un batch, con una guardia per riga.
 * (In questi post feed_votes.applied è sempre uguale a value: lì applySingle non fa nulla.)
 */
async function applyShares(db: D1Database, postId: string, voterId: string, now: number): Promise<boolean> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { results: rows } = await db
      .prepare(
        `SELECT s.user_id, s.value, s.applied
           FROM feed_vote_shares s JOIN feed_posts p ON p.id = s.post_id
          WHERE s.post_id = ? AND s.voter_id = ? AND p.status = 'open' AND p.archived_at IS NULL AND p.season_closed_at IS NULL
            AND (s.applied IS NOT s.value OR s.value = '0')`,
      )
      .bind(postId, voterId)
      .all<{ user_id: string; value: string; applied: string | null }>();
    if (rows.length === 0) return true;
    const stmts: D1PreparedStatement[] = [seasonOpenGuard(db, postId)];
    for (const row of rows) {
      const delta = BigInt(row.value) - BigInt(row.applied ?? "0");
      stmts.push(
        guard(
          db,
          "EXISTS (SELECT 1 FROM feed_vote_shares WHERE post_id = ? AND voter_id = ? AND user_id = ? AND value = ? AND applied IS ?)",
          postId,
          voterId,
          row.user_id,
          row.value,
          row.applied,
        ),
      );
      if (delta !== 0n) {
        stmts.push(
          db
            .prepare(
              `UPDATE users SET aura = CAST(CAST(aura AS INTEGER) + ?1 AS TEXT), aura_sort = CAST(CAST(aura AS INTEGER) + ?1 AS REAL)
                WHERE id = ?2`,
            )
            .bind(delta.toString(), row.user_id),
          db
            .prepare(
              `INSERT INTO aura_events (id, user_id, post_id, actor_id, delta, total_after, total_after_sort, created_at)
               SELECT ?, id, ?, ?, ?, aura, aura_sort, ? FROM users WHERE id = ?`,
            )
            .bind(crypto.randomUUID(), postId, voterId, delta.toString(), now, row.user_id),
        );
      }
      stmts.push(
        row.value === "0"
          ? db.prepare("DELETE FROM feed_vote_shares WHERE post_id = ? AND voter_id = ? AND user_id = ?").bind(postId, voterId, row.user_id)
          : db.prepare("UPDATE feed_vote_shares SET applied = value WHERE post_id = ? AND voter_id = ? AND user_id = ?").bind(postId, voterId, row.user_id),
      );
    }
    try {
      await db.batch(stmts);
      return true;
    } catch (err) {
      if (!isGuardFailure(err)) throw err;
      await pause(attempt);
    }
  }
  console.warn(`Aggiunta di aura (più persone) sul post ${postId} rimandata al cron dopo ${MAX_ATTEMPTS} tentativi`);
  return false;
}

/** Riallinea le aggiunte non ancora sommate (per es. i voti dei post vecchi ancora aperti). Lo esegue il cron. */
export async function applyPendingContributions(db: D1Database, limit = 300) {
  const { results } = await db
    .prepare(
      // CROSS JOIN: si parte dalle sole aggiunte in sospeso (indice parziale, migrazione 0022), non da tutti i post aperti
      `SELECT v.post_id, v.user_id FROM feed_votes v CROSS JOIN feed_posts p ON p.id = v.post_id
        WHERE p.status = 'open' AND p.archived_at IS NULL AND p.season_closed_at IS NULL AND v.applied IS NOT v.value
        ORDER BY v.updated_at LIMIT ?`,
    )
    .bind(limit)
    .all<{ post_id: string; user_id: string }>();
  const { results: shares } = await db
    .prepare(
      `SELECT s.post_id, s.voter_id AS user_id FROM feed_vote_shares s CROSS JOIN feed_posts p ON p.id = s.post_id
        WHERE s.rowid IN (SELECT rowid FROM feed_vote_shares WHERE applied IS NOT value OR value = '0')
          AND p.status = 'open' AND p.archived_at IS NULL AND p.season_closed_at IS NULL
        GROUP BY s.post_id, s.voter_id ORDER BY MIN(s.updated_at) LIMIT ?`,
    )
    .bind(limit)
    .all<{ post_id: string; user_id: string }>();
  for (const r of results) await applyContribution(db, r.post_id, r.user_id);
  for (const r of shares) await applyShares(db, r.post_id, r.user_id, Date.now());
  return results.length + shares.length;
}

/**
 * Toglie l'aggiunta di `userId` sul post, come se la togliesse lui (dalla 2.19.0: la usa la moderazione quando
 * una segnalazione dell'aura data viene accolta). Restituisce false se non c'era nessuna aggiunta.
 */
export async function removeContribution(db: D1Database, postId: string, userId: string, now = Date.now()): Promise<boolean> {
  const vote = await db.prepare("SELECT value FROM feed_votes WHERE post_id = ? AND user_id = ?").bind(postId, userId).first<{ value: string }>();
  if (!vote || vote.value === "0") return false;
  const others = (await db.prepare("SELECT COUNT(*) AS n FROM feed_post_people WHERE post_id = ?").bind(postId).first<number>("n")) ?? 0;
  if (others === 0) {
    await db.prepare("UPDATE feed_votes SET value = '0', updated_at = ? WHERE post_id = ? AND user_id = ?").bind(now, postId, userId).run();
  } else {
    await db.batch([
      db.prepare("DELETE FROM feed_votes WHERE post_id = ? AND user_id = ?").bind(postId, userId),
      db.prepare("UPDATE feed_vote_shares SET value = '0', updated_at = ? WHERE post_id = ? AND voter_id = ?").bind(now, postId, userId),
    ]);
  }
  await applyContribution(db, postId, userId, now);
  return true;
}
