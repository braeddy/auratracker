import { toUserPublic, type UserRow } from "../types";
import type { PhotoCheck } from "./photoCheck";

/** Cambia (o toglie, con `newKey` null) la foto profilo ed elimina quella vecchia. Con `onlyIf` solo se è ancora quella. */
export async function replaceAvatar(env: Env, userId: string, newKey: string | null, opts: { check?: PhotoCheck; onlyIf?: string } = {}) {
  const old = await env.DB.prepare("SELECT avatar_key FROM users WHERE id = ?").bind(userId).first<{ avatar_key: string | null }>();
  if (!opts.onlyIf || old?.avatar_key === opts.onlyIf) {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET avatar_key = ?1 WHERE id = ?2 AND (?3 IS NULL OR avatar_key = ?3)").bind(newKey, userId, opts.onlyIf ?? null),
      ...(newKey
        ? [
            env.DB.prepare(
              "INSERT INTO uploads (key, user_id, kind, created_at, attached_at, to_clean, check_state, check_reason) VALUES (?, ?, 'avatar', ?, ?, 0, ?, ?)",
            ).bind(newKey, userId, now, now, opts.check?.state ?? null, opts.check?.reason ?? null),
          ]
        : []),
      ...(old?.avatar_key ? [env.DB.prepare("DELETE FROM uploads WHERE key = ?").bind(old.avatar_key)] : []),
    ]);
    if (old?.avatar_key) await env.BUCKET.delete(old.avatar_key);
  }
  const row = await env.DB.prepare("SELECT id, username, display_name, avatar_key, verified_at FROM users WHERE id = ?").bind(userId).first<UserRow>();
  return toUserPublic(row!);
}
