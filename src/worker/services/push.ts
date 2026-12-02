/**
 * Notifiche push (Web Push con chiavi VAPID).
 * Le notifiche in-app vengono scritte in D1 come sempre; questa funzione "inoltra" quelle nuove
 * ai dispositivi abbonati. Si chiama dopo le richieste e dal cron: ogni notifica viene
 * reclamata in modo atomico (pushed_at), quindi parte una volta sola anche con chiamate in parallelo.
 */
import { buildPushHTTPRequest } from "@pushforge/builder";
import { DEFAULT_SETTINGS, userSettingsSchema, type UserSettings } from "../../shared/schemas";
import type { NotificationType } from "../../shared/types";

type PushEnv = Env & { VAPID_PRIVATE_KEY?: string; VAPID_SUBJECT?: string };

/** Le notifiche più vecchie di così non vengono più inviate come push (sarebbero fuori tempo). */
const MAX_AGE_MS = 60 * 60 * 1000;

function privateKey(env: Env): JsonWebKey | null {
  const raw = (env as PushEnv).VAPID_PRIVATE_KEY;
  if (!raw) return null;
  try {
    const jwk = JSON.parse(raw) as JsonWebKey;
    return jwk.kty === "EC" && jwk.d && jwk.x && jwk.y ? jwk : null;
  } catch {
    return null;
  }
}

const b64urlToBytes = (s: string) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (ch) => ch.charCodeAt(0));
const bytesToB64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

/** Chiave pubblica VAPID (formato "applicationServerKey" del browser), ricavata dalla privata. */
export function vapidPublicKey(env: Env): string | null {
  const jwk = privateKey(env);
  if (!jwk) return null;
  const x = b64urlToBytes(jwk.x!);
  const y = b64urlToBytes(jwk.y!);
  const raw = new Uint8Array(65);
  raw[0] = 0x04;
  raw.set(x, 1);
  raw.set(y, 33);
  return bytesToB64url(raw);
}

export function parseSettings(raw: string | null): UserSettings {
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const parsed = userSettingsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface PendingRow {
  id: string;
  user_id: string;
  type: NotificationType;
  group_id: string | null;
  post_id: string | null;
  created_at: number;
  group_name: string | null;
  group_emoji: string | null;
  actor_name: string | null;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export function pushContent(n: Pick<PendingRow, "type" | "group_id" | "post_id" | "group_name" | "group_emoji" | "actor_name">): PushPayload {
  if (n.type === "friend_request") {
    return { title: "🤝 Richiesta di amicizia", body: `${n.actor_name ?? "Qualcuno"} vuole essere tuo amico su AuraTracker.`, url: "/amici", tag: "amici" };
  }
  if (n.type === "friend_accepted") {
    return { title: "🎉 Nuovo amico", body: `${n.actor_name ?? "Qualcuno"} ha accettato la tua richiesta: ora vedi i post che lo riguardano.`, url: "/", tag: "amici" };
  }
  const who = n.actor_name ?? "Qualcuno";
  const where = n.group_name ? ` in ${n.group_emoji ?? ""} ${n.group_name}`.replace("  ", " ") : "";
  const url = n.group_id && n.post_id ? `/g/${n.group_id}/p/${n.post_id}` : n.group_id ? `/g/${n.group_id}` : "/notifiche";
  const tag = n.post_id ?? n.group_id ?? "aura";
  switch (n.type) {
    case "post_about_you":
      return { title: "👀 Un post su di te", body: `${who} ha pubblicato un post su di te${where}. Scopri quanta aura rischi!`, url, tag };
    case "vote_needed":
      return { title: "🗳️ Si vota!", body: `${who} ha aperto una votazione${where}: manca il tuo voto.`, url, tag };
    case "vote_closed":
      return { title: "🏁 Votazione chiusa", body: `Guarda il risultato${where}.`, url, tag };
  }
}

/** Invia un payload a tutti i dispositivi di un utente; elimina gli abbonamenti scaduti. Restituisce quanti invii sono riusciti. */
export async function sendToUser(env: Env, userId: string, payload: PushPayload): Promise<number> {
  const jwk = privateKey(env);
  if (!jwk) return 0;
  const { results: subs } = await env.DB.prepare("SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?")
    .bind(userId)
    .all<{ endpoint: string; p256dh: string; auth: string }>();
  const subject = (env as PushEnv).VAPID_SUBJECT || "https://github.com/braeddy/auratracker";
  let ok = 0;
  await Promise.allSettled(
    subs.map(async (s) => {
      const req = await buildPushHTTPRequest({
        privateJWK: jwk,
        subscription: { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        message: { payload: { ...payload }, adminContact: subject, options: { ttl: 6 * 60 * 60, urgency: "normal", topic: payload.tag.replaceAll("-", "").slice(0, 32) } },
      });
      const res = await fetch(req.endpoint, { method: "POST", headers: req.headers, body: req.body });
      if (res.status === 404 || res.status === 410) {
        // Abbonamento non più valido (app disinstallata, permesso revocato…)
        await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(s.endpoint).run();
      } else if (res.ok) {
        ok++;
      } else {
        console.warn(`Push rifiutata (${res.status}) da ${new URL(s.endpoint).host}`);
      }
      await res.body?.cancel();
    }),
  );
  return ok;
}

/** Preferenza che controlla un tipo di notifica (le amicizie hanno un interruttore solo). */
const prefKey = (t: NotificationType): keyof UserSettings["push"] => (t === "friend_request" || t === "friend_accepted" ? "friends" : t);

/** Notifiche di amicizia non ancora inviate come push (reclamate in modo atomico). */
async function claimFriendNotifications(env: Env, now: number): Promise<PendingRow[]> {
  const { results } = await env.DB.prepare(
    `UPDATE friend_notifications SET pushed_at = ?1
      WHERE id IN (SELECT id FROM friend_notifications WHERE pushed_at IS NULL ORDER BY created_at LIMIT 100)
      RETURNING id, user_id, type, actor_id, created_at`,
  )
    .bind(now)
    .all<{ id: string; user_id: string; type: NotificationType; actor_id: string; created_at: number }>();
  if (results.length === 0) return [];
  const actors = [...new Set(results.map((r) => r.actor_id))];
  const { results: names } = await env.DB.prepare(`SELECT id, display_name FROM users WHERE id IN (${actors.map((_, i) => `?${i + 1}`).join(",")})`)
    .bind(...actors)
    .all<{ id: string; display_name: string }>();
  const nameOf = new Map(names.map((u) => [u.id, u.display_name]));
  return results.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    type: r.type,
    group_id: null,
    post_id: null,
    created_at: r.created_at,
    group_name: null,
    group_emoji: null,
    actor_name: nameOf.get(r.actor_id) ?? null,
  }));
}

/** Inoltra come push le notifiche non ancora inviate. */
export async function flushPush(env: Env, now = Date.now()): Promise<number> {
  if (!privateKey(env)) return 0;
  const friendRows = await claimFriendNotifications(env, now);
  const { results: claimed } = await env.DB.prepare(
    `UPDATE notifications SET pushed_at = ?1
      WHERE id IN (SELECT id FROM notifications WHERE pushed_at IS NULL ORDER BY created_at LIMIT 100)
      RETURNING id`,
  )
    .bind(now)
    .all<{ id: string }>();
  const ids = claimed.map((r) => r.id);
  const { results: postRows } = ids.length === 0 ? { results: [] as PendingRow[] } : await env.DB.prepare(
    `SELECT n.id, n.user_id, n.type, n.group_id, n.post_id, n.created_at,
            g.name AS group_name, g.emoji AS group_emoji, a.display_name AS actor_name
       FROM notifications n
       LEFT JOIN groups g ON g.id = n.group_id
       LEFT JOIN users a ON a.id = n.actor_id
      WHERE n.id IN (${ids.map((_, i) => `?${i + 1}`).join(",")})
        AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = n.user_id)`,
  )
    .bind(...ids)
    .all<PendingRow>();
  const rows = [...postRows, ...friendRows];
  if (rows.length === 0) return 0;

  const users = [...new Set(rows.map((r) => r.user_id))];
  const settings = new Map<string, UserSettings>();
  if (users.length) {
    const { results } = await env.DB.prepare(`SELECT id, settings FROM users WHERE id IN (${users.map((_, i) => `?${i + 1}`).join(",")})`)
      .bind(...users)
      .all<{ id: string; settings: string | null }>();
    for (const u of results) settings.set(u.id, parseSettings(u.settings));
  }

  let sent = 0;
  for (const n of rows) {
    if (now - n.created_at > MAX_AGE_MS) continue;
    if (!(settings.get(n.user_id) ?? DEFAULT_SETTINGS).push[prefKey(n.type)]) continue;
    sent += await sendToUser(env, n.user_id, pushContent(n));
  }
  return sent;
}
