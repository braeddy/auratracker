import * as Application from "expo-application";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { File, Paths } from "expo-file-system";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import { post } from "./api";

/**
 * Notifiche push native (dalla 0.22.0, con la webapp 2.26.0). Niente Expo Push Service (regola «mai il cloud di
 * Expo»): l'app prende il token nativo del dispositivo (APNs su iOS, FCM su Android) e lo manda al Worker
 * (`POST /api/push/app/register`), che poi parla direttamente con Apple e Google. Il token è legato alla
 * sessione: uscendo dall'account il server lo dimentica da solo.
 */

/** La build ha la capacità Push (`AURA_PUSH_ENV` in app.config.js)? Con la firma gratuita no. */
export const pushAvailable = Platform.OS === "android" || (Constants.expoConfig?.extra?.push ?? "off") !== "off";

export type PushPermission = "granted" | "denied" | "undetermined";

// Con l'app aperta la notifica si vede lo stesso in alto (senza suono): la campanella intanto si aggiorna.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** «Disattiva» in Impostazioni → Notifiche: spente su questo telefono anche col permesso del sistema (come la webapp). */
const offFile = () => new File(Paths.document, "notifiche-spente");
let off = (() => {
  try {
    return offFile().exists;
  } catch {
    return false;
  }
})();
function setOff(v: boolean) {
  off = v;
  try {
    if (v && !offFile().exists) offFile().create();
    if (!v && offFile().exists) offFile().delete();
  } catch {
    /* resta solo in memoria */
  }
}

let permission: PushPermission = "undetermined";
/** Lo stato mostrato: «on» attive, «off» da attivare, «denied» bloccate dalle Impostazioni del telefono. */
export type PushState = "on" | "off" | "denied";
let state: PushState = "off";
const listeners = new Set<() => void>();
function update() {
  const next: PushState = permission === "denied" ? "denied" : permission === "granted" && !off ? "on" : "off";
  if (next === state) return;
  state = next;
  for (const l of listeners) l();
}
function setPermission(p: PushPermission) {
  permission = p;
  update();
}

/** Lo stato delle notifiche di questo telefono (si aggiorna anche tornando dalle Impostazioni del sistema). */
export function usePushState(): PushState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      void refreshPermission();
      const sub = AppState.addEventListener("change", (s) => s === "active" && void refreshPermission());
      return () => {
        listeners.delete(l);
        sub.remove();
      };
    },
    () => state,
  );
}

const toPermission = (s: Notifications.NotificationPermissionsStatus): PushPermission =>
  s.granted || s.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL || s.ios?.status === Notifications.IosAuthorizationStatus.EPHEMERAL
    ? "granted"
    : s.canAskAgain && s.status !== "denied"
      ? "undetermined"
      : "denied";

async function refreshPermission(): Promise<PushPermission> {
  const p = toPermission(await Notifications.getPermissionsAsync());
  setPermission(p);
  return p;
}

async function ensureChannel() {
  // Su Android il canale «default» è quello indicato dal Worker nei messaggi FCM.
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", { name: "Notifiche", importance: Notifications.AndroidImportance.HIGH });
  }
}

/** Ultimo token mandato al server in questa apertura (per non rimandarlo a ogni chiamata). */
let sentToken: string | null = null;

async function sendToken(token: string) {
  // Ambiente di prova di APNs: build di sviluppo (profilo development) e simulatore, che non ha profilo e
  // quindi risponde null. Le build di TestFlight e dell'App Store rispondono «production» o null → produzione.
  const sandbox =
    Platform.OS === "ios" &&
    (!Device.isDevice ||
      (await Application.getIosPushNotificationServiceEnvironmentAsync().catch(() => null)) === "development");
  await post("/push/app/register", { platform: Platform.OS === "ios" ? "ios" : "android", token, sandbox });
  sentToken = token;
}

/** Prende il token del dispositivo e lo manda al server. Non lancia mai: senza chiavi o senza rete riprova alla prossima apertura. */
async function registerDevice(): Promise<boolean> {
  try {
    await ensureChannel();
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data !== "string" || !data) return false;
    if (data !== sentToken) await sendToken(data);
    return true;
  } catch (e) {
    console.warn("Push: token del dispositivo non disponibile", e);
    return false;
  }
}

/**
 * Una volta per apertura, dopo l'accesso (come `syncPush()` della webapp): con il permesso rimanda il token;
 * se il permesso è stato tolto dalle Impostazioni del telefono, toglie il token anche dal server.
 */
export async function syncPush(): Promise<void> {
  if (!pushAvailable) return;
  try {
    const p = await refreshPermission();
    if (p === "granted" && !off) await registerDevice();
    else if (p === "denied" && Platform.OS === "android") {
      const { data } = await Notifications.getDevicePushTokenAsync();
      if (typeof data === "string") await post("/push/app/unregister", { token: data });
      sentToken = null;
    }
  } catch {
    /* riprova alla prossima apertura */
  }
}

/** Chiede il permesso (la prima volta il sistema mostra il suo avviso) e registra il telefono. */
export async function enablePush(): Promise<PushPermission> {
  setOff(false);
  const p = toPermission(await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: true } }));
  setPermission(p);
  if (p === "granted" && !(await registerDevice())) throw new Error("Non sono riuscito a registrare il telefono per le notifiche. Riprova tra poco.");
  return p;
}

/** «Disattiva»: il server dimentica questo telefono; il permesso del sistema resta com'è. */
export async function disablePush(): Promise<void> {
  const { data } = await Notifications.getDevicePushTokenAsync();
  if (typeof data === "string") await post("/push/app/unregister", { token: data });
  sentToken = null;
  setOff(true);
  update();
}

/** Chiamata all'uscita dall'account: il server toglie già il token con la sessione, qui si dimentica e basta. */
export function forgetPushToken() {
  sentToken = null;
}

/** Quando il token cambia (succede raramente: reinstallazione, ripristino), si rimanda. */
export function watchPushToken(): () => void {
  const sub = Notifications.addPushTokenListener(({ data }) => {
    if (state === "on" && typeof data === "string" && data !== sentToken) void sendToken(data).catch(() => undefined);
  });
  return () => sub.remove();
}

/** L'indirizzo (della webapp) che il Worker mette nella notifica: `url` nei dati FCM o nel payload APNs. */
export function notificationUrl(n: Notifications.Notification): string | null {
  const data = n.request.content.data as Record<string, unknown> | null | undefined;
  const trigger = n.request.trigger as { payload?: Record<string, unknown> } | null;
  const url = data?.url ?? trigger?.payload?.url;
  return typeof url === "string" && url.startsWith("/") ? url : null;
}

/** Apre nell'app la schermata che corrisponde all'indirizzo della webapp (gli stessi di `pushContent` nel Worker). */
export function openPushUrl(url: string | null) {
  const u = new URL(url ?? "/notifiche", "https://auratracker.it");
  const post = u.searchParams.get("post");
  const page = /^\/p\/([\w-]+)$/.exec(u.pathname);
  const season = /^\/stagione\/(\d+)$/.exec(u.pathname);
  if (u.pathname === "/" && post) router.dismissTo({ pathname: "/", params: { post } });
  else if (page) router.push(`/p/${page[1]}`);
  else if (season) router.push(`/stagione/${season[1]}`);
  else if (u.pathname === "/amici") router.navigate("/amici");
  else if (u.pathname === "/impostazioni" || u.pathname === "/impostazioni/notifiche") router.push("/impostazioni/notifiche");
  else router.push("/notifiche");
}
