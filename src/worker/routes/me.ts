import { Hono } from "hono";
import { updateMeSchema } from "../../shared/schemas";
import { readJson } from "../lib/validate";
import { ApiError } from "../lib/errors";
import { hitLimit } from "../lib/ratelimit";
import { putImage, readImage } from "../services/uploads";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

export const meRoutes = new Hono<AppEnv>();

meRoutes.get("/", (c) => {
  const { sessionId: _s, ...user } = c.get("user");
  return c.json({ user });
});

meRoutes.patch("/", async (c) => {
  const input = await readJson(c, updateMeSchema);
  const { sessionId: _s, ...user } = c.get("user");
  await c.env.DB.prepare("UPDATE users SET display_name = ? WHERE id = ?").bind(input.displayName, user.id).run();
  return c.json({ user: { ...user, displayName: input.displayName } });
});

async function replaceAvatar(env: Env, userId: string, newKey: string | null) {
  const old = await env.DB.prepare("SELECT avatar_key FROM users WHERE id = ?").bind(userId).first<{ avatar_key: string | null }>();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET avatar_key = ? WHERE id = ?").bind(newKey, userId),
    ...(newKey ? [env.DB.prepare("INSERT INTO uploads (key, user_id, kind, created_at, attached_at) VALUES (?, ?, 'avatar', ?, ?)").bind(newKey, userId, now, now)] : []),
    ...(old?.avatar_key ? [env.DB.prepare("DELETE FROM uploads WHERE key = ?").bind(old.avatar_key)] : []),
  ]);
  if (old?.avatar_key) await env.BUCKET.delete(old.avatar_key);
  const row = await env.DB.prepare("SELECT id, username, display_name, avatar_key FROM users WHERE id = ?").bind(userId).first<UserRow>();
  return toUserPublic(row!);
}

/** POST /api/me/avatar (multipart, campo "file") */
meRoutes.post("/avatar", async (c) => {
  const me = c.get("user");
  if (await hitLimit(c.env.DB, `avatar:${me.id}`, 20, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const img = await readImage(c.req.raw);
  const key = `avatars/${me.id}/${crypto.randomUUID()}.${img.ext}`;
  await putImage(c.env.BUCKET, key, img, me.id);
  return c.json({ user: await replaceAvatar(c.env, me.id, key) });
});

meRoutes.delete("/avatar", async (c) => c.json({ user: await replaceAvatar(c.env, c.get("user").id, null) }));
