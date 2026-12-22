/**
 * Toglie dai video MP4 e MOV i metadati nascosti, prima di tutto la posizione GPS (dalla 2.36.0). I telefoni la
 * scrivono nel file e i video si caricano così come sono: chi scaricava il file poteva leggere dov'era stato girato.
 *
 * Un MP4 è una sequenza di riquadri («box»: 4 byte di lunghezza, 4 di tipo, contenuto). Quelli con i metadati si
 * riempiono di zeri e diventano `free` («spazio vuoto»): la lunghezza non cambia, quindi gli indici che puntano a
 * immagini e audio restano validi e il video è identico. Si azzerano:
 * - `udta`, `meta`, `uuid` dentro `moov` e le sue tracce (posizione, modello del telefono, XMP);
 * - i riquadri sconosciuti e i byte in coda al file (alcuni telefoni aggiungono lì i loro dati);
 * - le tracce che registrano la posizione durante il video (GoPro, DJI, Android), con i loro campioni in `mdat`.
 * I WebM non passano di qui: i telefoni non li producono.
 */

interface Patch {
  start: number;
  end: number;
  /** Byte da scrivere; senza, si azzera. */
  data?: Uint8Array;
}
interface Box {
  type: string;
  start: number;
  /** Inizio del contenuto. */
  body: number;
  end: number;
}

const MAX_MOOV = 16 * 1024 * 1024;
const MAX_TOP_BOXES = 400;
const FREE = new TextEncoder().encode("free");
/** I riquadri di primo livello che servono a riprodurre il video: gli altri si azzerano. */
const KEEP_TOP = new Set(["ftyp", "styp", "moov", "mdat", "moof", "mfra", "sidx", "ssix", "prft", "wide"]);
const PRIVATE_BOXES = new Set(["udta", "meta", "uuid"]);
const KEEP_HANDLERS = new Set(["vide", "soun", "auxv", "tmcd"]);

export class VideoFormatError extends Error {}

const fourcc = (b: Uint8Array, at: number) => String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!);
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

/** Il riquadro che comincia al byte `at` di `b`; `base` è la posizione di `b` nel file. Null se non è valido. */
function readBox(b: Uint8Array, at: number, limit: number, base = 0): Box | null {
  if (at + 8 > b.length) return null;
  const v = view(b);
  let size = v.getUint32(at);
  let header = 8;
  if (size === 1) {
    if (at + 16 > b.length) return null;
    size = Number(v.getBigUint64(at + 8));
    header = 16;
  } else if (size === 0) size = limit - (base + at);
  const start = base + at;
  if (size < header || start + size > limit) return null;
  return { type: fourcc(b, at + 4), start, body: start + header, end: start + size };
}

function children(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  let at = from;
  while (at + 8 <= to) {
    const box = readBox(b, at, to);
    if (!box) break;
    out.push(box);
    at = box.end;
  }
  return out;
}

const blank = (box: Box): Patch[] => [
  { start: box.start + 4, end: box.start + 8, data: FREE },
  { start: box.body, end: box.end },
];

/** La traccia registra (o può registrare) la posizione? Quelle dell'iPhone senza posizione si lasciano stare. */
function tracksLocation(handler: string, stsd: Uint8Array): boolean {
  if (KEEP_HANDLERS.has(handler)) return false;
  const text = new TextDecoder("latin1").decode(stsd);
  if (text.includes("mebx")) return text.toLowerCase().includes("location");
  return true;
}

/** Dove stanno in `mdat` i campioni di una traccia. */
function sampleRanges(b: Uint8Array, stbl: Box[]): Array<[number, number]> {
  const find = (t: string) => stbl.find((x) => x.type === t);
  const stsz = find("stsz");
  const stsc = find("stsc");
  const stco = find("stco") ?? find("co64");
  if (!stsz || !stsc || !stco) return [];
  const v = view(b);
  const fixed = v.getUint32(stsz.body + 4);
  const samples = v.getUint32(stsz.body + 8);
  const runs = v.getUint32(stsc.body + 4);
  const chunks = v.getUint32(stco.body + 4);
  const out: Array<[number, number]> = [];
  let sample = 0;
  let run = 0;
  for (let c = 0; c < chunks && sample < samples; c++) {
    while (run + 1 < runs && v.getUint32(stsc.body + 8 + (run + 1) * 12) <= c + 1) run++;
    const perChunk = v.getUint32(stsc.body + 8 + run * 12 + 4);
    const start = stco.type === "stco" ? v.getUint32(stco.body + 8 + c * 4) : Number(v.getBigUint64(stco.body + 8 + c * 8));
    const count = Math.min(perChunk, samples - sample);
    let size = fixed * count;
    if (!fixed) for (let i = 0; i < count; i++) size += v.getUint32(stsz.body + 12 + (sample + i) * 4);
    sample += count;
    if (size > 0) out.push([start, start + size]);
  }
  return out;
}

/** Le modifiche dentro `moov` (posizioni relative a `moov`) e i campioni da azzerare (posizioni nel file). */
function moovPatches(moov: Uint8Array): { patches: Patch[]; samples: Array<[number, number]> } {
  const patches: Patch[] = [];
  const samples: Array<[number, number]> = [];
  const root = readBox(moov, 0, moov.length);
  if (!root) throw new VideoFormatError("moov non valido");
  const clean = (boxes: Box[]) => boxes.filter((x) => PRIVATE_BOXES.has(x.type)).forEach((x) => patches.push(...blank(x)));
  const top = children(moov, root.body, root.end);
  clean(top);
  for (const trak of top.filter((x) => x.type === "trak")) {
    const inTrak = children(moov, trak.body, trak.end);
    const mdia = inTrak.find((x) => x.type === "mdia");
    const inMdia = mdia ? children(moov, mdia.body, mdia.end) : [];
    const hdlr = inMdia.find((x) => x.type === "hdlr");
    const minf = inMdia.find((x) => x.type === "minf");
    const stblBox = minf && children(moov, minf.body, minf.end).find((x) => x.type === "stbl");
    const stbl = stblBox ? children(moov, stblBox.body, stblBox.end) : [];
    const stsd = stbl.find((x) => x.type === "stsd");
    const handler = hdlr && hdlr.body + 12 <= hdlr.end ? fourcc(moov, hdlr.body + 8) : "";
    if (handler && tracksLocation(handler, stsd ? moov.subarray(stsd.body, stsd.end) : new Uint8Array())) {
      samples.push(...sampleRanges(moov, stbl));
      patches.push(...blank(trak));
      continue;
    }
    clean(inTrak);
    clean(inMdia);
  }
  return { patches, samples };
}

/** Ordina le modifiche e unisce le zone da azzerare che si toccano. */
function tidy(patches: Patch[]): Patch[] {
  const out: Patch[] = [];
  for (const p of patches.filter((x) => x.end > x.start).sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && !last.data && !p.data && p.start <= last.end) last.end = Math.max(last.end, p.end);
    else out.push({ ...p });
  }
  return out;
}

/** Le modifiche da fare al file, leggendone solo le intestazioni e `moov`. */
async function planPatches(size: number, read: (offset: number, length: number) => Promise<Uint8Array>): Promise<Patch[]> {
  const patches: Patch[] = [];
  const mdats: Box[] = [];
  const samples: Array<[number, number]> = [];
  let hasMoov = false;
  let at = 0;
  let lastWasData = false;
  for (let n = 0; at + 8 <= size; n++) {
    if (n >= MAX_TOP_BOXES) throw new VideoFormatError("troppi riquadri");
    const box = readBox(await read(at, Math.min(16, size - at)), 0, size, at);
    if (!box) {
      // `mdat` tagliato: sono immagini e audio, si lascia
      lastWasData = fourcc(await read(at + 4, 4), 0) === "mdat";
      break;
    }
    if (box.type === "mdat") mdats.push(box);
    else if (box.type === "moov") {
      if (box.end - box.start > MAX_MOOV) throw new VideoFormatError("moov troppo grande");
      hasMoov = true;
      const m = moovPatches(await read(box.start, box.end - box.start));
      patches.push(...m.patches.map((p) => ({ ...p, start: p.start + box.start, end: p.end + box.start })));
      samples.push(...m.samples);
    } else if (!KEEP_TOP.has(box.type)) patches.push(...blank(box));
    at = box.end;
  }
  // Senza `moov` non è un video riproducibile: niente da ripulire.
  if (!hasMoov) return [];
  if (at < size && !lastWasData) patches.push({ start: at, end: size });
  for (const [from, to] of samples) {
    for (const m of mdats) patches.push({ start: Math.max(from, m.body), end: Math.min(to, m.end) });
  }
  return tidy(patches);
}

/** Modifiche vicine si fanno insieme, leggendo in memoria il pezzo che le contiene. */
const JOIN_GAP = 128 * 1024;
const MAX_WINDOW = 4 * 1024 * 1024;
const ZEROS = 256 * 1024;

interface Window {
  start: number;
  end: number;
  /** Vuoto: il pezzo diventa tutto zeri e non serve leggerlo. */
  patches: Patch[];
}

function windows(patches: Patch[]): Window[] {
  const out: Window[] = [];
  for (const p of patches) {
    if (!p.data && p.end - p.start > ZEROS) {
      out.push({ start: p.start, end: p.end, patches: [] });
      continue;
    }
    const last = out[out.length - 1];
    if (last?.patches.length && p.start - last.end <= JOIN_GAP && p.end - last.start <= MAX_WINDOW) {
      last.end = p.end;
      last.patches.push(p);
    } else out.push({ start: p.start, end: p.end, patches: [p] });
  }
  return out;
}

async function readRange(bucket: R2Bucket, key: string, offset: number, length: number): Promise<R2ObjectBody> {
  const part = await bucket.get(key, { range: { offset, length } });
  if (!part) throw new Error("File sparito durante la pulizia.");
  return part;
}

/** Copia il file applicando le modifiche: i pezzi intatti passano da R2 a R2 senza toccare il JavaScript (poca CPU). */
async function copyPatched(bucket: R2Bucket, key: string, size: number, patches: Patch[], out: WritableStream<Uint8Array>) {
  const copy = async (from: number, to: number) => {
    if (to > from) await (await readRange(bucket, key, from, to - from)).body.pipeTo(out, { preventClose: true });
  };
  const write = async (chunks: Iterable<Uint8Array>) => {
    const writer = out.getWriter();
    for (const c of chunks) await writer.write(c);
    writer.releaseLock();
  };
  let pos = 0;
  for (const w of windows(patches)) {
    await copy(pos, w.start);
    if (w.patches.length === 0) {
      for (let at = w.start; at < w.end; at += ZEROS) await write([new Uint8Array(Math.min(ZEROS, w.end - at))]);
    } else {
      const bytes = new Uint8Array(await (await readRange(bucket, key, w.start, w.end - w.start)).arrayBuffer());
      for (const p of w.patches) {
        if (p.data) bytes.set(p.data, p.start - w.start);
        else bytes.fill(0, p.start - w.start, p.end - w.start);
      }
      await write([bytes]);
    }
    pos = w.end;
  }
  await copy(pos, size);
  await out.close();
}

/**
 * Ripulisce un video già su R2, riscrivendolo sulla stessa chiave solo se c'è qualcosa da togliere. Se qualcosa va
 * storto (o nel frattempo il file è stato eliminato) l'originale resta com'è. Restituisce true se l'ha riscritto.
 */
export async function cleanVideo(bucket: R2Bucket, key: string): Promise<boolean> {
  const head = await bucket.head(key);
  if (!head) return false;
  let patches: Patch[];
  try {
    patches = await planPatches(head.size, async (offset, length) => new Uint8Array(await (await readRange(bucket, key, offset, length)).arrayBuffer()));
  } catch (err) {
    // lettura fuori dai limiti: le tabelle del file sono sbagliate
    throw err instanceof RangeError ? new VideoFormatError(err.message) : err;
  }
  if (patches.length === 0) return false;
  const { readable, writable } = new FixedLengthStream(head.size);
  const [saved] = await Promise.all([
    bucket.put(key, readable, { httpMetadata: head.httpMetadata, customMetadata: head.customMetadata, onlyIf: { etagMatches: head.etag } }),
    copyPatched(bucket, key, head.size, patches, writable).catch(async (err) => {
      // senza questo il salvataggio resterebbe in attesa dei byte mancanti
      await writable.abort(err).catch(() => {});
      throw err;
    }),
  ]);
  return saved !== null;
}

/**
 * Dal cron: ripulisce un video già pubblicato per volta (quelli di prima della 2.36.0). Prima lo segna come «non
 * riuscito», così un file che fa fallire il Worker non viene riprovato all'infinito.
 */
export async function cleanOldVideo(env: Env): Promise<boolean> {
  const row = await env.DB.prepare("SELECT key FROM uploads WHERE to_clean = 1 ORDER BY created_at LIMIT 1").first<{ key: string }>();
  if (!row) return false;
  const mark = (v: number) => env.DB.prepare("UPDATE uploads SET to_clean = ? WHERE key = ?").bind(v, row.key).run();
  await mark(2);
  if (/\.(mp4|mov)$/.test(row.key)) await cleanVideo(env.BUCKET, row.key);
  await mark(0);
  return true;
}
