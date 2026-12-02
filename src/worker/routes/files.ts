import { Hono } from "hono";
import { ApiError } from "../lib/errors";
import { requireMember } from "../lib/membership";
import { FRIEND_IDS_SQL } from "../services/friends";
import { hitLimit } from "../lib/ratelimit";
import { KEY_RE, MAX_PENDING_UPLOADS, putImage, putVideoStream, readImage } from "../services/uploads";
import type { AppEnv } from "../types";

/** POST /api/uploads?groupId=… → foto (multipart) o video (corpo grezzo video/*) per un nuovo post, da indicare poi in imageKey. */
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
  let key: string;
  if ((c.req.header("content-type") ?? "").startsWith("video/")) {
    // Video: corpo grezzo, in streaming.
    key = await putVideoStream(c.env.BUCKET, c.req.raw, (ext) => `posts/${groupId}/${crypto.randomUUID()}.${ext}`, me.id);
  } else {
    const img = await readImage(c.req.raw);
    key = `posts/${groupId}/${crypto.randomUUID()}.${img.ext}`;
    await putImage(c.env.BUCKET, key, img, me.id);
  }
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
  if (m[1] === "posts") {
    // Membri del gruppo, oppure amici della persona di cui parla il post (lo vedono nella Home).
    const me = c.get("user").id;
    const member = await c.env.DB.prepare("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?").bind(m[2]!, me).first();
    if (!member) {
      const friendPost = await c.env.DB.prepare(`SELECT 1 FROM posts p WHERE p.image_key = ?2 AND p.target_user_id IN (${FRIEND_IDS_SQL})`)
        .bind(me, key)
        .first();
      if (!friendPost) throw new ApiError("NOT_MEMBER");
    }
  }
  // Supporto alle richieste parziali (Range): Safari su iPhone le richiede per riprodurre i video.
  const rangeHeader = c.req.header("range");
  const obj = await c.env.BUCKET.get(key, rangeHeader ? { range: c.req.raw.headers } : undefined);
  if (!obj) throw new ApiError("NOT_FOUND", "File non trovato.");
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("Accept-Ranges", "bytes");
  let status = 200;
  if (rangeHeader && obj.range) {
    const r = obj.range as { offset?: number; length?: number; suffix?: number };
    const start = r.suffix !== undefined ? obj.size - r.suffix : (r.offset ?? 0);
    const length = r.suffix !== undefined ? r.suffix : (r.length ?? obj.size - start);
    headers.set("Content-Range", `bytes ${start}-${start + length - 1}/${obj.size}`);
    headers.set("Content-Length", String(length));
    status = 206;
  } else {
    headers.set("Content-Length", String(obj.size));
  }
  // Le chiavi sono uniche e mai riscritte: il browser può tenerle in cache a lungo (ma solo lui: "private").
  headers.set("Cache-Control", "private, max-age=31536000, immutable");
  headers.set("Content-Disposition", "inline");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  return new Response(obj.body, { status, headers });
});
