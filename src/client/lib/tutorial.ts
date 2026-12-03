/** Il tutorial: si apre da solo dopo la registrazione e si riapre da «Modifica profilo» (componente in components/Tutorial.tsx). */

export const TUTORIAL_OPEN_EVENT = "aura:tutorial";
const pendingKey = (userId: string) => `aura:tutorial:da-vedere:${userId}`;

/** Da chiamare appena l'account è creato: il tutorial comparirà da solo. */
export function markTutorialPending(userId: string) {
  try {
    localStorage.setItem(pendingKey(userId), "1");
  } catch {
    // senza localStorage niente tutorial automatico: resta in «Modifica profilo»
  }
}

export function clearTutorialPending(userId: string) {
  try {
    localStorage.removeItem(pendingKey(userId));
  } catch {
    // pazienza
  }
}

export function isTutorialPending(userId: string) {
  try {
    return localStorage.getItem(pendingKey(userId)) === "1";
  } catch {
    return false;
  }
}

/** Riapre il tutorial (dalle impostazioni). */
export function openTutorial() {
  window.dispatchEvent(new Event(TUTORIAL_OPEN_EVENT));
}
