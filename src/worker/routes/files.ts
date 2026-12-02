import { Hono } from "hono";
import { ApiError } from "../lib/errors";
import { requireMember } from "../lib/membership";
import { hitLimit } from "../lib/ratelimit";
import { KEY_RE, MAX_PENDING_UPLOADS, putImage, readImage } from "../services/uploads";
import type { AppEnv } from "../types";

/** POST /api/uploads?groupId=… → foto per un nuovo post (va poi indicata in imageKey). */
export const uploadRoutes = new Hono<AppEnv>();

uploadRoutes.post("/", async (c) => {
  const me = c.get("user");
  const groupId = c.req.query("groupId") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(groupId)) throw new ApiError("VALIDATION", "Gruppo non valido.");
  await requireMember(c.env.DB, groupId, me.id);
  const pending = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM uploads WHERE user_id = ? AND attached_at IS NULL")
    .bind(me.id)
    .first<{ n: number }>();
  if ((pending?.n ?? 0) >= MAX_PENDING_UPLOADS) throw new ApiError("RATE_LIMITED", "Hai caricato troppe foto senza pubblicarle. Riprova più tardi.");
  if (await hitLimit(c.env.DB, `upload:${me.id}`, 60, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const img = await readImage(c.req.raw);
  const key = `posts/${groupId}/${crypto.randomUUID()}.${img.ext}`;
  await putImage(c.env.BUCKET, key, img, me.id);
  await c.env.DB.prepare("INSERT INTO uploads (key, user_id, group_id, kind, created_at) VALUES (?, ?, ?, 'post', ?)")
    .bind(key, me.id, groupId, Date.now())
    .run();
  return c.json({ key, url: `/api/files/${key}` }, 201);
});

/** GET /api/files/<chiave>: foto dei post solo ai membri del gruppo, avatar a chi ha fatto l'accesso. */
export const fileRoutes = new Hono<AppEnv>();

fileRoutes.get("/*", async (c) => {
  const key = c.req.path.replace(/^\/api\/files\//, "");
  const m = KEY_RE.exec(key);
  if (!m) throw new ApiError("NOT_FOUND", "File non trovato.");
  if (m[1] === "posts") await requireMember(c.env.DB, m[2]!, c.get("user").id);
  const obj = await c.env.BUCKET.get(key);
  if (!obj) throw new ApiError("NOT_FOUND", "File non trovato.");
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  // Le chiavi sono uniche e mai riscritte: il browser può tenerle in cache a lungo (ma solo lui: "private").
  headers.set("Cache-Control", "private, max-age=31536000, immutable");
  headers.set("Content-Disposition", "inline");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  return new Response(obj.body, { headers });
});
