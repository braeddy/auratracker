import { get, post } from "../api/client";
import { isIOS, isStandalone } from "../pwa";

export type PushState = "unsupported" | "needs-install" | "no-sw" | "denied" | "off" | "on";

export function pushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export async function getPushState(): Promise<PushState> {
  // Su iPhone le push web funzionano solo con l'app aggiunta alla schermata Home.
  if (isIOS() && !isStandalone()) return "needs-install";
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await registration();
  if (!reg) return "no-sw";
  const sub = await reg.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

function keyToBytes(base64url: string) {
  const s = atob(base64url.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(s, (ch) => ch.charCodeAt(0));
}

/** Chiede il permesso e abbona questo dispositivo. Lancia un Error con un messaggio in italiano. */
export async function enablePush() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Permesso negato. Puoi riattivarlo dalle impostazioni del telefono o del browser.");
  const { publicKey } = await get<{ publicKey: string | null }>("/push/key");
  if (!publicKey) throw new Error("Le notifiche push non sono ancora attive sul server.");
  const reg = await registration();
  if (!reg) throw new Error("Le notifiche push funzionano solo nella versione pubblicata dell'app.");
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
  await post("/push/subscribe", sub.toJSON());
}

/**
 * Riallinea l'abbonamento di questo dispositivo col server, in silenzio (dalla 2.12.1).
 * Il server può averlo perso (risposta 404/410 del servizio push, troppi dispositivi, endpoint rinnovato da
 * Chrome su Android) mentre il telefono lo crede ancora attivo: le notifiche smettevano di arrivare senza
 * nessun avviso. Se il permesso c'è, rimanda l'abbonamento (o ne crea uno nuovo, senza chiedere nulla).
 * Una volta per apertura dell'app; non lancia mai.
 */
let synced = false;
export async function syncPush() {
  if (synced) return;
  synced = true;
  try {
    if (!pushSupported() || Notification.permission !== "granted") return;
    const reg = await registration();
    if (!reg) return;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { publicKey } = await get<{ publicKey: string | null }>("/push/key");
      if (!publicKey) return;
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
    }
    await post("/push/subscribe", sub.toJSON());
  } catch {
    /* si riprova alla prossima apertura */
  }
}

export async function disablePush() {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await post("/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}
