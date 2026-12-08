import { File, Paths } from "expo-file-system";

/**
 * Il tutorial (come src/client/lib/tutorial.ts della webapp): si apre da solo dopo la registrazione e si riapre da
 * «Modifica profilo» → «Come funziona». Il segno «da vedere» sta in un file dell'app, solo su questo telefono.
 */

const pendingFile = (userId: string) => new File(Paths.document, `tutorial-da-vedere-${userId.replace(/[^\w-]/g, "")}`);

/** Da chiamare appena l'account è creato: il tutorial comparirà da solo. */
export function markTutorialPending(userId: string) {
  try {
    const f = pendingFile(userId);
    if (!f.exists) f.create();
  } catch {
    // niente tutorial automatico: resta in «Modifica profilo»
  }
}

export function clearTutorialPending(userId: string) {
  try {
    const f = pendingFile(userId);
    if (f.exists) f.delete();
  } catch {
    // pazienza
  }
}

export function isTutorialPending(userId: string) {
  try {
    return pendingFile(userId).exists;
  } catch {
    return false;
  }
}

const listeners = new Set<() => void>();

/** Riapre il tutorial (`TutorialHost` lo ascolta). */
export function openTutorial() {
  listeners.forEach((l) => l());
}

export function onTutorialOpen(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
