import { readFlag, writeFlag } from "./storage";

/**
 * Il tutorial: si apre da solo dopo la registrazione e si riapre da «Modifica profilo» → «Come funziona».
 * Il segno «da vedere» sta solo su questo dispositivo.
 */
const pendingKey = (userId: string) => `aura:tutorial:da-vedere:${userId}`;

/** Da chiamare appena l'account è creato: il tutorial comparirà da solo. */
export const markTutorialPending = (userId: string) => void writeFlag(pendingKey(userId), true);
export const clearTutorialPending = (userId: string) => void writeFlag(pendingKey(userId), false);
export const isTutorialPending = (userId: string) => readFlag(pendingKey(userId));

const listeners = new Set<() => void>();

/** Riapre il tutorial (lo ascolta il componente del tutorial con `onTutorialOpen`). */
export function openTutorial() {
  listeners.forEach((l) => l());
}

export function onTutorialOpen(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
