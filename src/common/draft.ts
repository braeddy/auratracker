import { readJson, writeItem, writeJson } from "./storage";

/**
 * Bozza del nuovo post (dalla 2.18.0, comune a webapp e app dalla 2.32.0): se si esce dal nuovo post senza
 * pubblicare, persone, aura, racconto e foto già caricate restano su questo dispositivo (`aura:bozza:<id>`) e tornano
 * alla prossima apertura. Le foto caricate e non pubblicate il worker le cancella dopo 24 ore: oltre le 20 ore la
 * bozza non le tiene. Il tipo dei media lo sceglie la piattaforma (l'app ci aggiunge il file sul telefono).
 */
export interface DraftMedia {
  key: string;
  url: string;
  type: "image" | "video";
}

export interface PostDraft<M extends DraftMedia = DraftMedia> {
  targets: string[];
  body: string;
  /** Aura scelta (stringa intera con il segno); null se non scelta. */
  vote: string | null;
  media: M[];
  savedAt: number;
}

const MEDIA_KEEP_MS = 20 * 60 * 60 * 1000;
const key = (userId: string) => `aura:bozza:${userId}`;

/** Le sole persone scelte non fanno una bozza: serve almeno il racconto, una foto o l'aura. */
export function isEmptyDraft(d: { body: string; media: unknown[]; vote: string | null }): boolean {
  return !d.body.trim() && d.media.length === 0 && !d.vote;
}

function isMedia(m: unknown): m is DraftMedia {
  const x = m as Partial<DraftMedia> | null;
  return !!x && typeof x.key === "string" && typeof x.url === "string" && (x.type === "image" || x.type === "video");
}

/** `fixMedia` sistema ogni media riletto (l'app toglie il file locale se non c'è più). */
export function loadDraft<M extends DraftMedia = DraftMedia>(userId: string, fixMedia?: (m: M) => M): PostDraft<M> | null {
  const d = readJson(key(userId)) as Partial<PostDraft<M>> | null;
  if (!d || typeof d !== "object") return null;
  const savedAt = typeof d.savedAt === "number" ? d.savedAt : 0;
  const media =
    Array.isArray(d.media) && Date.now() - savedAt < MEDIA_KEEP_MS ? (d.media.filter(isMedia) as M[]) : [];
  const draft: PostDraft<M> = {
    targets: Array.isArray(d.targets) ? d.targets.filter((x): x is string => typeof x === "string") : [],
    body: typeof d.body === "string" ? d.body : "",
    vote: typeof d.vote === "string" && /^-?\d+$/.test(d.vote) ? d.vote : null,
    media: fixMedia ? media.map(fixMedia) : media,
    savedAt,
  };
  return isEmptyDraft(draft) ? null : draft;
}

/** Se non si salva (spazio pieno, navigazione privata), pazienza. */
export function saveDraft<M extends DraftMedia>(userId: string, d: Omit<PostDraft<M>, "savedAt">) {
  if (isEmptyDraft(d)) writeItem(key(userId), null);
  else writeJson(key(userId), { ...d, savedAt: Date.now() });
}

export function clearDraft(userId: string) {
  writeItem(key(userId), null);
}
