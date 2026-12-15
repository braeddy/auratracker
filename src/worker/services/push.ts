/**
 * Notifiche push (Web Push con chiavi VAPID).
 * Le notifiche in-app vengono scritte in D1 come sempre; questa funzione "inoltra" quelle nuove
 * ai dispositivi abbonati. Si chiama dopo le richieste e dal cron: ogni notifica viene
 * reclamata in modo atomico (pushed_at), quindi parte una volta sola anche con chiamate in parallelo.
 */
import { buildPushHTTPRequest } from "@pushforge/builder";
import { DEFAULT_SETTINGS, userSettingsSchema, type UserSettings } from "../../shared/schemas";
import { nameAndOthers } from "../../shared/people";
import type { NotificationType } from "../../shared/types";
import { nativePushConfigured, sendNativeToUser } from "./nativePush";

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
  post_id: string | null;
  created_at: number;
  actor_name: string | null;
  /** Nome della persona del post; NULL se è chi riceve la notifica («di te»). */
  target_name: string | null;
  /** Quante altre persone riguarda il post (dalla 1.7.0). */
  others?: number | null;
  /** Testo del commento in cui si è citati (comment_mention, dalla 2.18.0) o a cui è andato il «mi piace» (comment_like, dalla 2.30.0). */
  comment_body?: string | null;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Inizio di un commento per il testo della push. */
function excerpt(text: string, max = 90): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

export function pushContent(n: Pick<PendingRow, "type" | "post_id" | "actor_name" | "target_name" | "others" | "comment_body">): PushPayload {
  const who = n.actor_name ?? "Qualcuno";
  // un post nuovo si apre nella Home, sul post (dalla 2.7.0; prima la pagina del post)
  const url = n.post_id ? `/?post=${n.post_id}` : "/notifiche";
  const tag = n.post_id ?? "aura";
  switch (n.type) {
    case "post_about_you":
      return { title: "👀 Un post su di te", body: `${who} ha pubblicato un post su di te. Scopri quanta aura ti ha dato!`, url, tag };
    case "vote_needed":
      return { title: "✨ Dai la tua aura", body: `${who} ha pubblicato un post su ${n.target_name ? nameAndOthers(n.target_name, n.others ?? 0) : "un tuo amico"}: aggiungi o togli aura anche tu.`, url, tag };
    case "vote_closed":
      return { title: "🏁 Votazione chiusa", body: `Il post su ${n.target_name ?? "di te"} è chiuso: guarda il risultato.`, url, tag };
    case "friend_request":
      return { title: "🤝 Richiesta di amicizia", body: `${who} vuole essere tuo amico su AuraTracker.`, url: "/amici", tag: "amici" };
    case "friend_accepted":
      return { title: "🎉 Nuovo amico", body: `${who} ha accettato la tua richiesta: ora vedi i post che lo riguardano.`, url: "/amici", tag: "amici" };
    case "media_consent":
      // la decisione si prende nella pagina del post (dalla 2.23.0)
      return {
        title: "📸 Approvi la foto?",
        body: `${who} vuole pubblicare un post su di te con foto o video. Decidi tu se può uscire con le foto.`,
        url: n.post_id ? `/p/${n.post_id}` : "/notifiche",
        tag: n.post_id ? `c${n.post_id}` : "aura",
      };
    case "comment_mention":
      // la menzione sta nei commenti, quindi si apre la pagina del post (dalla 2.18.0)
      return {
        title: `💬 ${who} ti ha citato`,
        body: n.comment_body ? `«${excerpt(n.comment_body)}»` : `${who} ti ha citato in un commento.`,
        url: n.post_id ? `/p/${n.post_id}` : "/notifiche",
        tag: n.post_id ? `m${n.post_id}` : "aura",
      };
    case "comment_like":
      // «mi piace» al tuo commento (dalla 2.30.0): si apre la pagina del post, dove stanno i commenti
      return {
        title: `❤️ A ${who} piace il tuo commento`,
        body: n.comment_body ? `«${excerpt(n.comment_body)}»` : `${who} ha messo mi piace al tuo commento.`,
        url: n.post_id ? `/p/${n.post_id}` : "/notifiche",
        tag: n.post_id ? `l${n.post_id}` : "aura",
      };
  }
}

/** Ci sono push da inviare da qualche parte: web (VAPID) o app (APNs/FCM, dalla 2.26.0). */
export const pushConfigured = (env: Env) => privateKey(env) !== null || nativePushConfigured(env);

/**
 * Invia un payload a tutti i dispositivi di un utente: browser e PWA (Web Push) e, dalla 2.26.0, l'app (APNs e FCM).
 * Elimina abbonamenti e token scaduti. Restituisce quanti invii sono riusciti.
 */
export async function sendToUser(env: Env, userId: string, payload: PushPayload): Promise<number> {
  const [web, app] = await Promise.all([sendWebToUser(env, userId, payload), sendNativeToUser(env, userId, payload)]);
  return web + app;
}

async function sendWebToUser(env: Env, userId: string, payload: PushPayload): Promise<number> {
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
const prefKey = (t: NotificationType): keyof UserSettings["push"] =>
  t === "friend_request" || t === "friend_accepted"
    ? "friends"
    : t === "comment_mention"
      ? "mentions"
      : t === "comment_like"
        ? "comment_likes"
        : t === "media_consent"
          ? "post_about_you"
          : t;

/** Inoltra come push le notifiche non ancora inviate (ognuna una volta sola: reclamate in modo atomico). */
export async function flushPush(env: Env, now = Date.now()): Promise<number> {
  if (!pushConfigured(env)) return 0;
  const claim = (table: string) =>
    env.DB.prepare(
      `UPDATE ${table} SET pushed_at = ?1
        WHERE id IN (SELECT id FROM ${table} WHERE pushed_at IS NULL ORDER BY created_at LIMIT 100)
        RETURNING id`,
    )
      .bind(now)
      .all<{ id: string }>();
  const [claimed, claimedMentions, claimedConsents, claimedLikes] = await Promise.all([
    claim("user_notifications"),
    claim("mention_notifications"),
    claim("post_media_consents"),
    claim("comment_like_notifications"),
  ]);
  const rows = [
    ...(await loadPending(env, claimed.results.map((r) => r.id))),
    ...(await loadMentions(env, claimedMentions.results.map((r) => r.id))),
    ...(await loadConsents(env, claimedConsents.results.map((r) => r.id))),
    ...(await loadCommentLikes(env, claimedLikes.results.map((r) => r.id))),
  ];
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

/** Chi riceve la notifica ha almeno un dispositivo: un browser abbonato o l'app (dalla 2.26.0). */
const HAS_DEVICE = `(EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = n.user_id)
         OR EXISTS (SELECT 1 FROM device_push_tokens d WHERE d.user_id = n.user_id))`;

/** Le menzioni appena reclamate, con il testo del commento (dalla 2.18.0). */
async function loadMentions(env: Env, ids: string[]): Promise<PendingRow[]> {
  if (ids.length === 0) return [];
  const { results } = await env.DB.prepare(
    `SELECT n.id, n.user_id, 'comment_mention' AS type, n.post_id, n.created_at, a.display_name AS actor_name,
            NULL AS target_name, 0 AS others, c.body AS comment_body
       FROM mention_notifications n
       LEFT JOIN users a ON a.id = n.actor_id
       LEFT JOIN feed_comments c ON c.id = n.comment_id
      WHERE n.id IN (${ids.map((_, i) => `?${i + 1}`).join(",")})
        AND ${HAS_DEVICE}`,
  )
    .bind(...ids)
    .all<PendingRow>();
  return results;
}

/**
 * I «mi piace» ai commenti appena reclamati (dalla 2.30.0), con il testo del commento. Se nel frattempo il «mi piace»
 * è stato tolto, niente push (e rimettendolo non ne parte un'altra: la notifica è già stata reclamata).
 */
async function loadCommentLikes(env: Env, ids: string[]): Promise<PendingRow[]> {
  if (ids.length === 0) return [];
  const { results } = await env.DB.prepare(
    `SELECT n.id, n.user_id, 'comment_like' AS type, n.post_id, n.created_at, a.display_name AS actor_name,
            NULL AS target_name, 0 AS others, c.body AS comment_body
       FROM comment_like_notifications n
       LEFT JOIN users a ON a.id = n.actor_id
       LEFT JOIN feed_comments c ON c.id = n.comment_id
      WHERE n.id IN (${ids.map((_, i) => `?${i + 1}`).join(",")})
        AND EXISTS (SELECT 1 FROM feed_comment_likes l WHERE l.comment_id = n.comment_id AND l.user_id = n.actor_id)
        AND ${HAS_DEVICE}`,
  )
    .bind(...ids)
    .all<PendingRow>();
  return results;
}

/** Le richieste di consenso per foto e video appena reclamate (dalla 2.23.0). */
async function loadConsents(env: Env, ids: string[]): Promise<PendingRow[]> {
  if (ids.length === 0) return [];
  const { results } = await env.DB.prepare(
    `SELECT n.id, n.user_id, 'media_consent' AS type, n.post_id, n.created_at, a.display_name AS actor_name, NULL AS target_name, 0 AS others
       FROM post_media_consents n
       LEFT JOIN users a ON a.id = n.actor_id
      WHERE n.id IN (${ids.map((_, i) => `?${i + 1}`).join(",")}) AND n.status = 'pending'
        AND ${HAS_DEVICE}`,
  )
    .bind(...ids)
    .all<PendingRow>();
  return results;
}

async function loadPending(env: Env, ids: string[]): Promise<PendingRow[]> {
  if (ids.length === 0) return [];
  const { results: rows } = await env.DB.prepare(
    `SELECT n.id, n.user_id, n.type, n.post_id, n.created_at, a.display_name AS actor_name,
            CASE WHEN p.target_user_id = n.user_id THEN NULL ELSE t.display_name END AS target_name,
            (SELECT COUNT(*) FROM feed_post_people pp WHERE pp.post_id = p.id) AS others
       FROM user_notifications n
       LEFT JOIN users a ON a.id = n.actor_id
       LEFT JOIN feed_posts p ON p.id = n.post_id
       LEFT JOIN users t ON t.id = p.target_user_id
      WHERE n.id IN (${ids.map((_, i) => `?${i + 1}`).join(",")})
        AND ${HAS_DEVICE}`,
  )
    .bind(...ids)
    .all<PendingRow>();
  return rows;
}
