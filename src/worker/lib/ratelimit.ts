// Rate limiting semplice dei tentativi di login, con contatori in D1.

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const MAX_FAILURES_PER_USER = 5;
export const MAX_FAILURES_PER_IP = 20;

function keys(ip: string, username: string) {
  return { ip: `ip:${ip}`, user: `user:${username.toLowerCase()}` };
}

/** true se IP o username hanno superato i tentativi falliti nella finestra corrente. */
export async function isLoginBlocked(db: D1Database, ip: string, username: string, now = Date.now()) {
  const k = keys(ip, username);
  const { results } = await db
    .prepare("SELECT key, count FROM login_attempts WHERE key IN (?, ?) AND window_start > ?")
    .bind(k.ip, k.user, now - LOGIN_WINDOW_MS)
    .all<{ key: string; count: number }>();
  return results.some((r) => r.count >= (r.key === k.ip ? MAX_FAILURES_PER_IP : MAX_FAILURES_PER_USER));
}

export async function recordLoginFailure(db: D1Database, ip: string, username: string, now = Date.now()) {
  const k = keys(ip, username);
  const upsert = db.prepare(
    `INSERT INTO login_attempts (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN window_start > ?3 THEN count + 1 ELSE 1 END,
       window_start = CASE WHEN window_start > ?3 THEN window_start ELSE ?2 END`,
  );
  await db.batch([upsert.bind(k.ip, now, now - LOGIN_WINDOW_MS), upsert.bind(k.user, now, now - LOGIN_WINDOW_MS)]);
}

export async function clearLoginFailures(db: D1Database, username: string) {
  await db.prepare("DELETE FROM login_attempts WHERE key = ?").bind(keys("", username).user).run();
}
