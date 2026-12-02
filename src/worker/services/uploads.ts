/** Caricamento immagini su R2: controlli di tipo sui byte reali, chiavi non indovinabili. */
import { ApiError } from "../lib/errors";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Caricamenti non usati da più di così vengono eliminati dal cron. */
export const ORPHAN_TTL_MS = 24 * 60 * 60 * 1000;

const TYPES = [
  { mime: "image/jpeg", ext: "jpg", test: (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/png", ext: "png", test: (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: "image/gif", ext: "gif", test: (b: Uint8Array) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 },
  {
    mime: "image/webp",
    ext: "webp",
    test: (b: Uint8Array) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP",
  },
] as const;

/** Chiavi ammesse: avatars/<userId>/<uuid>.<ext> oppure posts/<groupId>/<uuid>.<ext> */
export const KEY_RE = /^(avatars|posts)\/([0-9a-f-]{36})\/[0-9a-f-]{36}\.(jpg|png|gif|webp)$/;

/** Legge il campo "file" da un multipart e ne verifica dimensione e formato (dai byte, non dal nome). */
export async function readImage(req: Request): Promise<{ bytes: ArrayBuffer; mime: string; ext: string }> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_UPLOAD_BYTES + 64 * 1024) throw new ApiError("VALIDATION", "Immagine troppo grande (massimo 5 MB).");
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError("BAD_REQUEST", "Caricamento non valido.");
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw new ApiError("VALIDATION", "Nessuna immagine ricevuta.");
  if (file.size > MAX_UPLOAD_BYTES) throw new ApiError("VALIDATION", "Immagine troppo grande (massimo 5 MB).");
  const bytes = await file.arrayBuffer();
  const head = new Uint8Array(bytes.slice(0, 12));
  const type = TYPES.find((t) => t.test(head));
  if (!type) throw new ApiError("VALIDATION", "Formato non supportato: usa JPG, PNG, WebP o GIF.");
  return { bytes, mime: type.mime, ext: type.ext };
}

export async function putImage(bucket: R2Bucket, key: string, img: { bytes: ArrayBuffer; mime: string }, userId: string) {
  await bucket.put(key, img.bytes, {
    httpMetadata: { contentType: img.mime },
    customMetadata: { uploader: userId },
  });
}

/** Elimina tutti gli oggetti con un certo prefisso (es. le foto di un gruppo eliminato). */
export async function deletePrefix(bucket: R2Bucket, prefix: string) {
  let cursor: string | undefined;
  do {
    const list = await bucket.list({ prefix, cursor, limit: 1000 });
    if (list.objects.length) await bucket.delete(list.objects.map((o) => o.key));
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
}

/** Massimo di foto caricate e non ancora pubblicate per utente (nelle ultime 24 ore). */
export const MAX_PENDING_UPLOADS = 20;

/** Elimina i caricamenti di post mai pubblicati (chiamato dal cron). */
export async function cleanupOrphanUploads(db: D1Database, bucket: R2Bucket, now = Date.now()) {
  const { results } = await db
    .prepare("SELECT key FROM uploads WHERE attached_at IS NULL AND created_at <= ? LIMIT 500")
    .bind(now - ORPHAN_TTL_MS)
    .all<{ key: string }>();
  if (results.length === 0) return 0;
  const keys = results.map((r) => r.key);
  await bucket.delete(keys);
  await db.batch(keys.map((k) => db.prepare("DELETE FROM uploads WHERE key = ? AND attached_at IS NULL").bind(k)));
  return keys.length;
}
