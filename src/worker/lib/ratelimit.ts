// Rate limiting con contatori in D1 (finestra fissa).
// Il contatore viene incrementato in modo atomico PRIMA dell'operazione: anche cento richieste
// in parallelo non superano il limite.

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const MAX_FAILURES_PER_USER = 5;
export const MAX_FAILURES_PER_IP = 20;

/** Incrementa il contatore `key` e restituisce true se il limite è stato superato. */
export async function hitLimit(db: D1Database, key: string, max: number, windowMs: number, now = Date.now()) {
  const row = await db
    .prepare(
      `INSERT INTO login_attempts (key, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN window_start > ?3 THEN count + 1 ELSE 1 END,
         window_start = CASE WHEN window_start > ?3 THEN window_start ELSE ?2 END
       RETURNING count`,
    )
    .bind(key, now, now - windowMs)
    .first<{ count: number }>();
  return (row?.count ?? 0) > max;
}

function loginKeys(ip: string, username: string) {
  return { ip: `ip:${ip}`, user: `user:${username.toLowerCase()}` };
}

/** Conta un tentativo di login (riuscito o no); true se IP o username hanno superato il limite. */
export async function countLoginAttempt(db: D1Database, ip: string, username: string, now = Date.now()) {
  const k = loginKeys(ip, username);
  const [byIp, byUser] = await Promise.all([
    hitLimit(db, k.ip, MAX_FAILURES_PER_IP, LOGIN_WINDOW_MS, now),
    hitLimit(db, k.user, MAX_FAILURES_PER_USER, LOGIN_WINDOW_MS, now),
  ]);
  return byIp || byUser;
}

/** Login riuscito: azzera i contatori dell'utente e dell'IP. */
export async function clearLoginFailures(db: D1Database, ip: string, username: string) {
  const k = loginKeys(ip, username);
  await db.prepare("DELETE FROM login_attempts WHERE key IN (?, ?)").bind(k.user, k.ip).run();
}
