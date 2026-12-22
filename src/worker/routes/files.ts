import { Hono } from "hono";
import { ApiError } from "../lib/errors";
import { VISIBLE_SQL } from "../services/posts";
import { hitLimit } from "../lib/ratelimit";
import { KEY_RE, MAX_PENDING_UPLOADS, putImage, putVideoStream, readImage } from "../services/uploads";
import { checkPhoto, type PhotoCheck } from "../services/photoCheck";
import { isReportedMedia } from "../services/reports";
import { isAdmin } from "../services/team";
import type { AppEnv } from "../types";

/** POST /api/uploads → foto (multipart) o video (corpo grezzo video/*) per un nuovo post, da indicare poi in imageKey. */
export const uploadRoutes = new Hono<AppEnv>();

uploadRoutes.post("/", async (c) => {
  const me = c.get("user");
  const pending = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM uploads WHERE user_id = ? AND attached_at IS NULL")
    .bind(me.id)
    .first<{ n: number }>();
  if ((pending?.n ?? 0) >= MAX_PENDING_UPLOADS) throw new ApiError("RATE_LIMITED", "Hai caricato troppe foto senza pubblicarle. Riprova più tardi.");
  if (await hitLimit(c.env.DB, `upload:${me.id}`, 60, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  let key: string;
  let check: PhotoCheck = { state: null, reason: null };
  if ((c.req.header("content-type") ?? "").startsWith("video/")) {
    // Video: corpo grezzo, in streaming.
    key = await putVideoStream(c.env.BUCKET, c.req.raw, (ext) => `posts/${me.id}/${crypto.randomUUID()}.${ext}`, me.id);
  } else {
    const img = await readImage(c.req.raw);
    check = await checkPhoto(c.env, img);
    key = `posts/${me.id}/${crypto.randomUUID()}.${img.ext}`;
    await putImage(c.env.BUCKET, key, img, me.id);
  }
  // Le chiavi sono posts/<chi carica>/<uuid>.<ext> (quelle vecchie dei gruppi restano posts/<gruppo>/…).
  await c.env.DB.prepare("INSERT INTO uploads (key, user_id, kind, created_at, to_clean, check_state, check_reason) VALUES (?, ?, 'post', ?, 0, ?, ?)")
    .bind(key, me.id, Date.now(), check.state, check.reason)
    .run();
  return c.json({ key, url: `/api/files/${key}` }, 201);
});

/** GET /api/files/<chiave>: foto e video dei post a chi può vedere il post, avatar a chi ha fatto l'accesso. */
export const fileRoutes = new Hono<AppEnv>();

/**
 * Permessi già controllati, nella memoria dell'isolato (dalla 2.22.0): un video si scarica a pezzi (richieste Range)
 * e ogni pezzo rifaceva le query di visibilità. Si ricordano solo i «sì», per 10 minuti: il browser tiene comunque
 * i file in cache per un anno (`immutable`), quindi un permesso tolto non sparisce prima neanche oggi.
 */
const ALLOWED_TTL = 10 * 60 * 1000;
const ALLOWED_MAX = 5000;
const allowed = new Map<string, number>();

function rememberAllowed(id: string, now: number) {
  if (allowed.size >= ALLOWED_MAX) {
    for (const [k, until] of allowed) if (until <= now) allowed.delete(k);
    if (allowed.size >= ALLOWED_MAX) allowed.clear();
  }
  allowed.set(id, now + ALLOWED_TTL);
}

fileRoutes.get("/*", async (c) => {
  const key = c.req.path.replace(/^\/api\/files\//, "");
  const m = KEY_RE.exec(key);
  if (!m) throw new ApiError("NOT_FOUND", "File non trovato.");
  if (m[1] === "posts") {
    const me = c.get("user").id;
    const memo = `${me}:${key}`;
    const now = Date.now();
    if ((allowed.get(memo) ?? 0) > now) return serveFile(c.env.BUCKET, key, c.req.raw);
    // Chi l'ha caricata (anteprima prima di pubblicare) oppure chi può vedere il post che la contiene.
    // Dalla 2.18.0 un post ha anche foto oltre la prima (feed_post_media).
    const ok =
      (await c.env.DB.prepare("SELECT 1 FROM uploads WHERE key = ? AND user_id = ?").bind(key, me).first()) ||
      (await c.env.DB.prepare(`SELECT 1 FROM feed_posts p WHERE p.image_key = ?2 AND ${VISIBLE_SQL}`).bind(me, key).first()) ||
      (await c.env.DB.prepare(
        `SELECT 1 FROM feed_post_media m JOIN feed_posts p ON p.id = m.post_id WHERE m.media_key = ?2 AND ${VISIBLE_SQL}`,
      )
        .bind(me, key)
        .first()) ||
      // il team vede le foto dei post segnalati, per poter decidere (dalla 2.36.0)
      ((await isAdmin(c.env, c.env.DB, c.get("user"))) && (await isReportedMedia(c.env.DB, key)));
    if (!ok) throw new ApiError("FORBIDDEN", "Non puoi vedere questo file.");
    rememberAllowed(memo, now);
  }
  return serveFile(c.env.BUCKET, key, c.req.raw);
});

async function serveFile(bucket: R2Bucket, key: string, req: Request) {
  // Supporto alle richieste parziali (Range): Safari su iPhone le richiede per riprodurre i video.
  const rangeHeader = req.headers.get("range");
  const obj = await bucket.get(key, rangeHeader ? { range: req.headers } : undefined);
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
}
