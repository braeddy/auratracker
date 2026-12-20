import { ANNOUNCEMENT } from "../shared/announcement";
import { readFlag, writeFlag } from "./storage";

/**
 * Il segno «annuncio già visto» (dalla 2.28.0), legato alla chiave dell'annuncio (src/shared/announcement.ts):
 * annuncio nuovo, chiave nuova, lo rivedono tutti. Solo su questo dispositivo.
 */
const key = () => `aura:annuncio:${ANNOUNCEMENT.key}`;

export const isAnnouncementSeen = () => readFlag(key());

/** Alla chiusura, e appena registrati (il tutorial racconta già le novità). */
export function markAnnouncementSeen() {
  writeFlag(key(), true);
}
