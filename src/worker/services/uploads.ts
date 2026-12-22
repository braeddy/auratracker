/** Caricamento immagini su R2: controlli di tipo sui byte reali, chiavi non indovinabili. */
import { ApiError } from "../lib/errors";
import { cleanVideo, VideoFormatError } from "./videoClean";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Video: caricati così come sono (niente ricompressione nel browser), quindi limite più alto. */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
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
export const KEY_RE = /^(avatars|posts)\/([0-9a-f-]{36})\/[0-9a-f-]{36}\.(jpg|png|gif|webp|mp4|mov|webm)$/;

const VIDEO_EXT = new Set(["mp4", "mov", "webm"]);
export function mediaTypeOfKey(key: string | null): "image" | "video" | null {
  if (!key) return null;
  return VIDEO_EXT.has(key.slice(key.lastIndexOf(".") + 1)) ? "video" : "image";
}

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.slice(from, to));

/** Riconosce il formato video dai primi byte: MP4/MOV ("ftyp" al byte 4) o WebM (EBML). */
function detectVideo(head: Uint8Array): { mime: string; ext: string } | null {
  if (head.length >= 12 && ascii(head, 4, 8) === "ftyp") {
    return ascii(head, 8, 12) === "qt  " ? { mime: "video/quicktime", ext: "mov" } : { mime: "video/mp4", ext: "mp4" };
  }
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return { mime: "video/webm", ext: "webm" };
  return null;
}

/**
 * Carica su R2 un video inviato come corpo grezzo della richiesta, in streaming:
 * il Worker non lo tiene mai tutto in memoria. Il formato si verifica sui primi byte.
 */
export async function putVideoStream(bucket: R2Bucket, req: Request, keyFor: (ext: string) => string, userId: string) {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (!len || !req.body) throw new ApiError("VALIDATION", "Nessun video ricevuto.");
  if (len > MAX_VIDEO_BYTES) throw new ApiError("VALIDATION", "Video troppo grande (massimo 50 MB). Prova con una clip più corta.");

  const reader = req.body.getReader();
  const first: Uint8Array[] = [];
  let have = 0;
  while (have < 12) {
    const { value, done } = await reader.read();
    if (done) break;
    first.push(value);
    have += value.byteLength;
  }
  const head = new Uint8Array(have);
  let off = 0;
  for (const c of first) {
    head.set(c, off);
    off += c.byteLength;
  }
  const type = detectVideo(head);
  if (!type) {
    await reader.cancel();
    throw new ApiError("VALIDATION", "Formato video non supportato: usa MP4, MOV o WebM.");
  }

  const key = keyFor(type.ext);
  const { readable, writable } = new FixedLengthStream(len);
  const pump = (async () => {
    const writer = writable.getWriter();
    for (const c of first) await writer.write(c);
    writer.releaseLock();
    reader.releaseLock();
    // il resto passa senza toccare il JavaScript: poca CPU anche con 50 MB
    await req.body!.pipeTo(writable);
  })();
  try {
    await Promise.all([bucket.put(key, readable, { httpMetadata: { contentType: type.mime }, customMetadata: { uploader: userId } }), pump]);
  } catch {
    await writable.abort().catch(() => {});
    throw new ApiError("VALIDATION", "Caricamento del video interrotto o incompleto. Riprova.");
  }
  // Via la posizione GPS e gli altri metadati (dalla 2.36.0). Se non ci si riesce il video non si pubblica.
  if (type.ext !== "webm") {
    try {
      await cleanVideo(bucket, key);
    } catch (err) {
      await bucket.delete(key);
      if (err instanceof VideoFormatError) throw new ApiError("VALIDATION", "Non riesco a leggere questo video. Prova con un altro.");
      throw err;
    }
  }
  return key;
}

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

/** Massimo di foto caricate e non ancora pubblicate per utente (nelle ultime 24 ore). Da 20 a 30 nella 2.18.0, con più foto per post. */
export const MAX_PENDING_UPLOADS = 30;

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
