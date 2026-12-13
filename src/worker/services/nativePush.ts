/**
 * Notifiche push native dell'app mobile (dalla 2.26.0): il Worker parla direttamente con APNs (iOS) e
 * FCM HTTP v1 (Android), senza l'Expo Push Service (regola «mai il cloud di Expo»).
 *
 * Segreti del Worker (finché mancano, quella piattaforma resta spenta e i token si salvano lo stesso):
 * - APNS_KEY: il contenuto del file .p8 (chiave «Apple Push Notifications service» dell'Apple Developer);
 * - APNS_KEY_ID: l'id della chiave (10 caratteri); APNS_TEAM_ID: il Team ID (10 caratteri);
 * - APNS_TOPIC (facoltativo): il bundle id, predefinito `it.auratracker.app`;
 * - FCM_SERVICE_ACCOUNT: il JSON dell'account di servizio di Firebase (project_id, client_email, private_key).
 */
import type { PushPayload } from "./push";

type NativeEnv = Env & {
  APNS_KEY?: string;
  APNS_KEY_ID?: string;
  APNS_TEAM_ID?: string;
  APNS_TOPIC?: string;
  FCM_SERVICE_ACCOUNT?: string;
};

export const DEFAULT_APNS_TOPIC = "it.auratracker.app";
/** Dopo così tanto una notifica non consegnata si lascia perdere (come le push web). */
const TTL_S = 6 * 60 * 60;

interface ApnsConfig {
  key: string;
  keyId: string;
  teamId: string;
  topic: string;
}
interface FcmConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

export function apnsConfig(env: Env): ApnsConfig | null {
  const e = env as NativeEnv;
  if (!e.APNS_KEY || !e.APNS_KEY_ID || !e.APNS_TEAM_ID) return null;
  return { key: e.APNS_KEY, keyId: e.APNS_KEY_ID.trim(), teamId: e.APNS_TEAM_ID.trim(), topic: e.APNS_TOPIC?.trim() || DEFAULT_APNS_TOPIC };
}

export function fcmConfig(env: Env): FcmConfig | null {
  const raw = (env as NativeEnv).FCM_SERVICE_ACCOUNT;
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as { project_id?: string; client_email?: string; private_key?: string };
    return j.project_id && j.client_email && j.private_key ? { projectId: j.project_id, clientEmail: j.client_email, privateKey: j.private_key } : null;
  } catch {
    return null;
  }
}

export const nativePushConfigured = (env: Env) => apnsConfig(env) !== null || fcmConfig(env) !== null;

// ---------- JWT firmati con WebCrypto ----------

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const b64urlText = (s: string) => b64url(new TextEncoder().encode(s));

function pemToDer(pem: string): ArrayBuffer {
  const body = pem
    .replace(/\\n/g, "\n")
    .replace(/-----(BEGIN|END)[^-]+-----/g, "")
    .replace(/\s+/g, "");
  return Uint8Array.from(atob(body), (ch) => ch.charCodeAt(0)).buffer;
}

async function signJwt(header: Record<string, string>, claims: Record<string, unknown>, pem: string, alg: "ES256" | "RS256"): Promise<string> {
  const algorithm = alg === "ES256" ? { name: "ECDSA", namedCurve: "P-256" } : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(pem), algorithm, false, ["sign"]);
  const input = `${b64urlText(JSON.stringify({ ...header, alg }))}.${b64urlText(JSON.stringify(claims))}`;
  // ECDSA di WebCrypto restituisce già r||s (64 byte), il formato che vuole JWT.
  const sig = await crypto.subtle.sign(alg === "ES256" ? { name: "ECDSA", hash: "SHA-256" } : "RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(input));
  return `${input}.${b64url(new Uint8Array(sig))}`;
}

// Cache per isolato: Apple chiede di non rigenerare il token più di una volta ogni 20 minuti (vale al massimo 1 ora).
let apnsJwt: { value: string; at: number; keyId: string } | null = null;
let fcmToken: { value: string; until: number; email: string } | null = null;

/** Solo per i test: dimentica i token in cache. */
export function resetNativePushCache() {
  apnsJwt = null;
  fcmToken = null;
}

async function apnsAuth(cfg: ApnsConfig, now: number): Promise<string> {
  if (apnsJwt && apnsJwt.keyId === cfg.keyId && now - apnsJwt.at < 40 * 60 * 1000) return apnsJwt.value;
  const iat = Math.floor(now / 1000);
  const value = await signJwt({ kid: cfg.keyId, typ: "JWT" }, { iss: cfg.teamId, iat }, cfg.key, "ES256");
  apnsJwt = { value, at: now, keyId: cfg.keyId };
  return value;
}

async function fcmAuth(cfg: FcmConfig, now: number): Promise<string | null> {
  if (fcmToken && fcmToken.email === cfg.clientEmail && now < fcmToken.until) return fcmToken.value;
  const iat = Math.floor(now / 1000);
  const assertion = await signJwt(
    { typ: "JWT" },
    { iss: cfg.clientEmail, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 3600 },
    cfg.privateKey,
    "RS256",
  );
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }).toString(),
  });
  if (!res.ok) {
    console.warn(`FCM: accesso rifiutato da Google (${res.status})`);
    await res.body?.cancel();
    return null;
  }
  const j = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) return null;
  fcmToken = { value: j.access_token, until: now + Math.max(60, (j.expires_in ?? 3600) - 300) * 1000, email: cfg.clientEmail };
  return j.access_token;
}

// ---------- Invio ----------

export interface DeviceToken {
  token: string;
  platform: "ios" | "android";
  sandbox: number;
}

/** Esito di un invio: «gone» = token non più valido, da cancellare. */
export type NativeResult = "ok" | "gone" | "error" | "off";

/** Il collapse-id di APNs può essere lungo al massimo 64 byte. */
const shortTag = (tag: string) => tag.slice(0, 64);

export async function sendApns(env: Env, d: DeviceToken, p: PushPayload, now = Date.now()): Promise<NativeResult> {
  const cfg = apnsConfig(env);
  if (!cfg) return "off";
  const host = d.sandbox ? "api.sandbox.push.apple.com" : "api.push.apple.com";
  const res = await fetch(`https://${host}/3/device/${d.token}`, {
    method: "POST",
    headers: {
      authorization: `bearer ${await apnsAuth(cfg, now)}`,
      "apns-topic": cfg.topic,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(Math.floor(now / 1000) + TTL_S),
      "apns-collapse-id": shortTag(p.tag),
      "content-type": "application/json",
    },
    body: JSON.stringify({ aps: { alert: { title: p.title, body: p.body }, sound: "default", "thread-id": p.tag }, url: p.url, body: { url: p.url } }),
  });
  if (res.ok) {
    await res.body?.cancel();
    return "ok";
  }
  const reason = ((await res.json().catch(() => ({}))) as { reason?: string }).reason ?? "";
  if (res.status === 410 || reason === "BadDeviceToken" || reason === "DeviceTokenNotForTopic" || reason === "Unregistered") return "gone";
  if (res.status === 403) apnsJwt = null; // chiave o token scaduti: la prossima volta se ne firma uno nuovo
  console.warn(`APNs: push rifiutata (${res.status} ${reason})`);
  return "error";
}

export async function sendFcm(env: Env, d: DeviceToken, p: PushPayload, now = Date.now()): Promise<NativeResult> {
  const cfg = fcmConfig(env);
  if (!cfg) return "off";
  const access = await fcmAuth(cfg, now);
  if (!access) return "error";
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/messages:send`, {
    method: "POST",
    headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
    body: JSON.stringify({
      message: {
        token: d.token,
        notification: { title: p.title, body: p.body },
        data: { url: p.url, tag: p.tag },
        android: {
          priority: "high",
          ttl: `${TTL_S}s`,
          collapse_key: p.tag,
          notification: { tag: p.tag, channel_id: "default", sound: "default" },
        },
      },
    }),
  });
  if (res.ok) {
    await res.body?.cancel();
    return "ok";
  }
  const err = ((await res.json().catch(() => ({}))) as { error?: { status?: string; message?: string; details?: { errorCode?: string }[] } }).error;
  const codes = [err?.status, ...(err?.details ?? []).map((x) => x.errorCode)];
  if (res.status === 404 || codes.includes("UNREGISTERED") || (res.status === 400 && /registration token/i.test(err?.message ?? ""))) return "gone";
  if (res.status === 401) fcmToken = null;
  console.warn(`FCM: push rifiutata (${res.status} ${err?.status ?? ""})`);
  return "error";
}

/** Invia a tutti i dispositivi dell'app di un utente; cancella i token non più validi. Restituisce quanti invii sono riusciti. */
export async function sendNativeToUser(env: Env, userId: string, payload: PushPayload): Promise<number> {
  if (!nativePushConfigured(env)) return 0;
  const { results } = await env.DB.prepare("SELECT token, platform, sandbox FROM device_push_tokens WHERE user_id = ?").bind(userId).all<DeviceToken>();
  let ok = 0;
  await Promise.allSettled(
    results.map(async (d) => {
      const r = d.platform === "ios" ? await sendApns(env, d, payload) : await sendFcm(env, d, payload);
      if (r === "ok") ok++;
      else if (r === "gone") await env.DB.prepare("DELETE FROM device_push_tokens WHERE token = ?").bind(d.token).run();
    }),
  );
  return ok;
}
