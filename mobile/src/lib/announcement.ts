import { ANNOUNCEMENT } from "@shared/announcement";
import { File, Paths } from "expo-file-system";

/**
 * Il segno «annuncio già visto» (dall'app 0.24.0), come la chiave `aura:annuncio:<versione>` della webapp: un file
 * dell'app legato alla chiave dell'annuncio, solo su questo telefono. Annuncio nuovo, chiave nuova: lo rivedono tutti.
 */
const seenFile = () => new File(Paths.document, `annuncio-visto-${ANNOUNCEMENT.key}`);

export function isAnnouncementSeen() {
  try {
    return seenFile().exists;
  } catch {
    return false;
  }
}

/** Alla chiusura, e appena registrati (il tutorial racconta già le novità). */
export function markAnnouncementSeen() {
  try {
    const f = seenFile();
    if (!f.exists) f.create();
  } catch {
    // pazienza: si richiude con la croce
  }
}
