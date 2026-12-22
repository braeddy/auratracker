import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { cleanOldVideo, cleanVideo } from "../src/worker/services/videoClean";
import { newUser } from "./helpers";

/** Costruisce MP4/MOV finti ma con la struttura vera: riquadri annidati, tabelle dei campioni, posizioni in `mdat`. */
const enc = (s: string) => new TextEncoder().encode(s);
const u32 = (...n: number[]) => {
  const b = new Uint8Array(n.length * 4);
  n.forEach((v, i) => new DataView(b.buffer).setUint32(i * 4, v));
  return b;
};
function cat(...parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
const box = (type: string, ...body: Uint8Array[]) => {
  const b = cat(...body);
  return cat(u32(b.length + 8), enc(type), b);
};
const ascii = (b: Uint8Array) => new TextDecoder("latin1").decode(b);

const GPS = "+45.4642+009.1900/";
const track = (handler: string, format: string, offset: number, sizes: number[], extra: Uint8Array[] = []) =>
  box(
    "trak",
    box("tkhd", enc("ROTAZIONE")),
    ...extra,
    box(
      "mdia",
      box("hdlr", u32(0, 0), enc(handler), u32(0, 0, 0)),
      box(
        "minf",
        box("stbl", box("stsd", u32(0, 1), enc(format)), box("stsc", u32(0, 1, 1, sizes.length, 1)), box("stsz", u32(0, 0, sizes.length, ...sizes)), box("stco", u32(0, 1, offset))),
      ),
    ),
  );

const VIDEO = enc("IMMAGINI-E-AUDIO");
const GPMD = enc(`GPS5 ${GPS}`);

function movie({ moovFirst = false, brand = "isom", pad = 0 } = {}) {
  const ftyp = box("ftyp", enc(brand), u32(0));
  const video = cat(VIDEO, new Uint8Array(pad).fill(7));
  const mdat = box("mdat", video, GPMD);
  const build = (mdatAt: number) =>
    box(
      "moov",
      box("mvhd", enc("DURATA")),
      track("vide", "avc1", mdatAt + 8, [video.length], [box("udta", enc(`traccia ${GPS}`)), box("meta", enc("modello iPhone"))]),
      track("meta", "gpmd", mdatAt + 8 + video.length, [5, GPMD.length - 5]),
      track("meta", "mebx face-info", mdatAt + 8, [4]),
      box("udta", box("xyz_", enc(GPS))),
      box("meta", enc(`com.apple.quicktime.location.ISO6709 ${GPS}`)),
    );
  const moovLen = build(0).length;
  const body = moovFirst ? cat(ftyp, build(ftyp.length + moovLen), mdat) : cat(ftyp, mdat, build(ftyp.length));
  return cat(body, box("uuid", enc(`XMP ${GPS}`)), enc(`SEFT coda ${GPS}`));
}

const stored = async (key: string) => new Uint8Array(await (await env.BUCKET.get(key))!.arrayBuffer());

describe("metadati dei video (dalla 2.36.0)", () => {
  for (const [name, opts] of [
    ["MP4 con moov in fondo", {}],
    ["MP4 con moov all'inizio", { moovFirst: true }],
    ["MOV dell'iPhone", { brand: "qt  " }],
    ["video lungo, copiato a pezzi", { pad: 700_000 }],
  ] as const) {
    it(`al caricamento sparisce la posizione, il resto non si muove di un byte: ${name}`, async () => {
      const u = await newUser();
      const original = movie(opts);
      expect(ascii(original)).toContain(GPS);
      const up = await u.uploadRaw("/uploads", original, "video/mp4");
      expect(up.status).toBe(201);
      const clean = await stored(up.body.key!);
      const text = ascii(clean);
      expect(clean.length).toBe(original.length);
      for (const s of [GPS, "GPS5", "iPhone", "XMP", "SEFT", "gpmd"]) expect(text).not.toContain(s);
      for (const s of ["IMMAGINI-E-AUDIO", "ROTAZIONE", "DURATA", "avc1", "mebx face-info"]) expect(text.indexOf(s)).toBe(ascii(original).indexOf(s));
      // ogni byte è quello di prima, oppure uno zero o la scritta «free»
      const changed = [...clean.keys()].filter((i) => clean[i] !== original[i] && clean[i] !== 0);
      expect(changed.every((i) => "free".includes(String.fromCharCode(clean[i]!)))).toBe(true);
      const head = await env.BUCKET.head(up.body.key!);
      expect(head!.httpMetadata!.contentType).toBe(opts && "brand" in opts ? "video/quicktime" : "video/mp4");
      expect(head!.customMetadata!.uploader).toBeTruthy();
    });
  }

  it("un video senza metadati non viene riscritto", async () => {
    const plain = cat(box("ftyp", enc("isom"), u32(0)), box("mdat", VIDEO), box("moov", box("mvhd", enc("DURATA")), track("vide", "avc1", 24, [VIDEO.length])));
    await env.BUCKET.put("posts/prova.mp4", plain);
    expect(await cleanVideo(env.BUCKET, "posts/prova.mp4")).toBe(false);
    expect(await stored("posts/prova.mp4")).toEqual(plain);
  });

  it("un video con le tabelle rotte non si pubblica e non resta su R2", async () => {
    const u = await newUser();
    const broken = cat(
      box("ftyp", enc("isom"), u32(0)),
      box(
        "moov",
        box("trak", box("mdia", box("hdlr", u32(0, 0), enc("meta"), u32(0)), box("minf", box("stbl", box("stsc", u32(0, 1, 1, 9, 1)), box("stsz", u32(0, 0, 90_000)), box("stco", u32(0, 9, 1)))))),
      ),
    );
    const before = (await env.BUCKET.list({ prefix: "posts/" })).objects.length;
    const up = await u.uploadRaw("/uploads", broken, "video/mp4");
    expect(up.status).toBe(400);
    expect(up.body.error!.message).toContain("Non riesco a leggere questo video");
    expect((await env.BUCKET.list({ prefix: "posts/" })).objects.length).toBe(before);
  });

  it("il cron ripulisce i video vecchi uno alla volta e non riprova all'infinito quelli rotti", async () => {
    await newUser();
    const id = (await env.DB.prepare("SELECT id FROM users ORDER BY created_at DESC LIMIT 1").first<{ id: string }>())!.id;
    const keys = [1, 2, 3].map(() => `posts/${id}/${crypto.randomUUID()}.mp4`);
    const old = movie();
    await env.BUCKET.put(keys[0]!, cat(box("ftyp", enc("isom"), u32(0)), box("moov", box("trak", box("mdia", box("hdlr", u32(0, 0), enc("meta"), u32(0)), box("minf", box("stbl", box("stsc", u32(0, 1, 1, 9, 1)), box("stsz", u32(0, 0, 90_000)), box("stco", u32(0, 9, 1)))))))));
    await env.BUCKET.put(keys[1]!, old);
    await env.BUCKET.put(keys[2]!, old);
    for (const [i, k] of keys.entries()) await env.DB.prepare("INSERT INTO uploads (key, user_id, kind, created_at, attached_at) VALUES (?, ?, 'post', ?, 1)").bind(k, id, i + 1).run();
    const state = async (k: string) => env.DB.prepare("SELECT to_clean FROM uploads WHERE key = ?").bind(k).first<number>("to_clean");

    await expect(cleanOldVideo(env)).rejects.toThrow();
    expect(await state(keys[0]!)).toBe(2);
    expect(await cleanOldVideo(env)).toBe(true);
    expect(await state(keys[1]!)).toBe(0);
    expect(ascii(await stored(keys[1]!))).not.toContain(GPS);
    expect(ascii(await stored(keys[2]!))).toContain(GPS);
    expect(await cleanOldVideo(env)).toBe(true);
    expect(await cleanOldVideo(env)).toBe(false);
  });
});
