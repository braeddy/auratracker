import { File, Paths } from "expo-file-system";
import type { UploadedMedia } from "./compose";

/**
 * Bozza del nuovo post (dalla 0.13.0, come src/client/lib/draft.ts della webapp 2.18.0): se si esce dal nuovo post
 * senza pubblicare, persone, aura, racconto e foto già caricate restano su questo telefono (file `bozza-<id>.json`
 * nei documenti dell'app) e tornano alla prossima apertura. Le foto caricate e non pubblicate il worker le cancella
 * dopo 24 ore: oltre le 20 ore la bozza non le tiene.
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
const draftFile = (userId: string) => new File(Paths.document, `bozza-${userId.replace(/[^a-zA-Z0-9_-]/g, "")}.json`);

/** Le sole persone scelte non fanno una bozza: serve almeno il racconto, una foto o l'aura. */
export function isEmptyDraft(d: Pick<PostDraft, "body" | "media" | "vote">): boolean {
  return !d.body.trim() && d.media.length === 0 && !d.vote;
}

const isMedia = (m: unknown): m is UploadedMedia => {
  const x = m as Partial<UploadedMedia> | null;
  return !!x && typeof x.key === "string" && typeof x.url === "string" && (x.type === "image" || x.type === "video");
};

/** Il file sul telefono può non esserci più (cache svuotata): allora l'anteprima viene dal server. */
function stillThere(uri: string | undefined) {
  if (!uri) return false;
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

export function loadDraft(userId: string): PostDraft | null {
  try {
    const f = draftFile(userId);
    if (!f.exists) return null;
    const d = JSON.parse(f.textSync()) as Partial<PostDraft>;
    const savedAt = typeof d.savedAt === "number" ? d.savedAt : 0;
    const draft: PostDraft = {
      targets: Array.isArray(d.targets) ? d.targets.filter((x): x is string => typeof x === "string") : [],
      body: typeof d.body === "string" ? d.body : "",
      vote: typeof d.vote === "string" && /^-?\d+$/.test(d.vote) ? d.vote : null,
      media:
        Array.isArray(d.media) && Date.now() - savedAt < MEDIA_KEEP_MS
          ? d.media.filter(isMedia).map((m) => (stillThere(m.localUri) ? m : { ...m, localUri: "" }))
          : [],
      savedAt,
    };
    return isEmptyDraft(draft) ? null : draft;
  } catch {
    return null;
  }
}

export function saveDraft(userId: string, d: Omit<PostDraft, "savedAt">) {
  try {
    const f = draftFile(userId);
    if (isEmptyDraft(d)) {
      if (f.exists) f.delete();
      return;
    }
    if (!f.exists) f.create();
    f.write(JSON.stringify({ ...d, savedAt: Date.now() }));
  } catch {
    // spazio pieno: la bozza non si salva
  }
}

export function clearDraft(userId: string) {
  try {
    const f = draftFile(userId);
    if (f.exists) f.delete();
  } catch {
    // niente
  }
}
