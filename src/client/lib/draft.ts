import type { UploadedMedia } from "../api/uploads";

/**
 * Bozza del nuovo post (dalla 2.18.0): se si esce da /nuovo senza pubblicare, persone, aura, racconto e foto già
 * caricate restano su questo dispositivo (localStorage `aura:bozza:<id>`) e tornano alla prossima apertura.
 * Le foto caricate e non pubblicate il worker le cancella dopo 24 ore: oltre le 20 ore la bozza non le tiene.
 */
export interface PostDraft {
  targets: string[];
  body: string;
  /** Aura scelta (stringa intera con il segno); null se non scelta. */
  vote: string | null;
  media: UploadedMedia[];
  savedAt: number;
}

const MEDIA_KEEP_MS = 20 * 60 * 60 * 1000;
const key = (userId: string) => `aura:bozza:${userId}`;

export function loadDraft(userId: string): PostDraft | null {
  try {
    const raw = localStorage.getItem(key(userId));
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<PostDraft>;
    const savedAt = typeof d.savedAt === "number" ? d.savedAt : 0;
    const draft: PostDraft = {
      targets: Array.isArray(d.targets) ? d.targets.filter((x): x is string => typeof x === "string") : [],
      body: typeof d.body === "string" ? d.body : "",
      vote: typeof d.vote === "string" && /^-?\d+$/.test(d.vote) ? d.vote : null,
      media:
        Array.isArray(d.media) && Date.now() - savedAt < MEDIA_KEEP_MS
          ? d.media.filter((m): m is UploadedMedia => !!m && typeof m.key === "string" && typeof m.url === "string" && (m.type === "image" || m.type === "video"))
          : [],
      savedAt,
    };
    return isEmptyDraft(draft) ? null : draft;
  } catch {
    return null;
  }
}

/** Le sole persone scelte non fanno una bozza: serve almeno il racconto, una foto o l'aura. */
export function isEmptyDraft(d: Pick<PostDraft, "body" | "media" | "vote">): boolean {
  return !d.body.trim() && d.media.length === 0 && !d.vote;
}

export function saveDraft(userId: string, d: Omit<PostDraft, "savedAt">) {
  try {
    if (isEmptyDraft(d)) localStorage.removeItem(key(userId));
    else localStorage.setItem(key(userId), JSON.stringify({ ...d, savedAt: Date.now() }));
  } catch {
    // spazio pieno o navigazione privata: la bozza non si salva
  }
}

export function clearDraft(userId: string) {
  try {
    localStorage.removeItem(key(userId));
  } catch {
    // niente
  }
}
