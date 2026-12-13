import { Hono } from "hono";
import { deviceTokenSchema, pushSubscriptionSchema, userSettingsSchema } from "../../shared/schemas";
import { z } from "zod";
import { ApiError } from "../lib/errors";
import { hitLimit } from "../lib/ratelimit";
import { readJson } from "../lib/validate";
import { apnsConfig, fcmConfig } from "../services/nativePush";
import { parseSettings, sendToUser, vapidPublicKey } from "../services/push";
import type { AppEnv } from "../types";

export const pushRoutes = new Hono<AppEnv>();

/** Chiave pubblica per l'abbonamento; null se le push non sono configurate sul server. */
pushRoutes.get("/key", (c) => c.json({ publicKey: vapidPublicKey(c.env) }));

pushRoutes.post("/subscribe", async (c) => {
  if (!vapidPublicKey(c.env)) throw new ApiError("CONFLICT", "Le notifiche push non sono ancora attive su questo server.");
  const sub = await readJson(c, pushSubscriptionSchema);
  const me = c.get("user");
  // Dalla 2.12.1 l'app rimanda l'abbonamento a ogni apertura: se lo conosciamo già non si toglie nessun dispositivo.
  const known = await c.env.DB.prepare("SELECT 1 FROM push_subscriptions WHERE endpoint = ? AND user_id = ?").bind(sub.endpoint, me.id).first();
  const count = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?").bind(me.id).first<{ n: number }>();
  if (!known && (count?.n ?? 0) >= 10) {
    // Tiene solo i 10 dispositivi usati più di recente (created_at si aggiorna a ogni apertura dell'app).
    await c.env.DB.prepare(
      "DELETE FROM push_subscriptions WHERE endpoint IN (SELECT endpoint FROM push_subscriptions WHERE user_id = ? ORDER BY created_at LIMIT 1)",
    )
      .bind(me.id)
      .run();
  }
  await c.env.DB.prepare(
    `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at`,
  )
    .bind(sub.endpoint, me.id, sub.keys.p256dh, sub.keys.auth, Date.now())
    .run();
  return c.json({ ok: true }, 201);
});

pushRoutes.post("/unsubscribe", async (c) => {
  const { endpoint } = await readJson(c, pushSubscriptionSchema.pick({ endpoint: true }));
  await c.env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?").bind(endpoint, c.get("user").id).run();
  return c.json({ ok: true });
});

/** App mobile (dalla 2.26.0): quali piattaforme hanno le chiavi sul server. */
pushRoutes.get("/app", (c) => c.json({ ios: apnsConfig(c.env) !== null, android: fcmConfig(c.env) !== null }));

/**
 * L'app registra il token del dispositivo a ogni apertura (anche senza chiavi sul server: partirà quando ci saranno).
 * Il token è legato alla sessione: uscendo dall'account, o con la sessione scaduta, sparisce in cascata.
 */
pushRoutes.post("/app/register", async (c) => {
  const d = await readJson(c, deviceTokenSchema);
  const me = c.get("user");
  const now = Date.now();
  const known = await c.env.DB.prepare("SELECT 1 FROM device_push_tokens WHERE token = ? AND user_id = ?").bind(d.token, me.id).first();
  if (!known) {
    // Come per i browser: al massimo 10 dispositivi, si tolgono quelli usati meno di recente.
    await c.env.DB.prepare(
      `DELETE FROM device_push_tokens WHERE token IN (
         SELECT token FROM device_push_tokens WHERE user_id = ?1 ORDER BY updated_at DESC LIMIT -1 OFFSET 9)`,
    )
      .bind(me.id)
      .run();
  }
  await c.env.DB.prepare(
    `INSERT INTO device_push_tokens (token, user_id, session_id, platform, sandbox, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
     ON CONFLICT (token) DO UPDATE SET user_id = excluded.user_id, session_id = excluded.session_id, platform = excluded.platform,
       sandbox = excluded.sandbox, updated_at = excluded.updated_at`,
  )
    .bind(d.token, me.id, me.sessionId, d.platform, d.sandbox ? 1 : 0, now)
    .run();
  return c.json({ ok: true }, 201);
});

/** L'app toglie il token (notifiche spente dal telefono). */
pushRoutes.post("/app/unregister", async (c) => {
  const { token } = await readJson(c, z.object({ token: z.string().min(1).max(4096) }));
  await c.env.DB.prepare("DELETE FROM device_push_tokens WHERE (token = ?1 OR token = lower(?1)) AND user_id = ?2").bind(token, c.get("user").id).run();
  return c.json({ ok: true });
});

pushRoutes.post("/test", async (c) => {
  const me = c.get("user");
  if (await hitLimit(c.env.DB, `pushtest:${me.id}`, 5, 15 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const sent = await sendToUser(c.env, me.id, {
    title: "✨ AuraTracker",
    body: "Le notifiche funzionano! Ti avviseremo quando si parla della tua aura.",
    url: "/impostazioni",
    tag: "test",
  });
  if (sent === 0) throw new ApiError("CONFLICT", "Nessun dispositivo ha ricevuto la notifica. Riattiva le notifiche su questo dispositivo.");
  return c.json({ sent });
});

/** Impostazioni dell'utente salvate sul server. */
export const settingsRoutes = new Hono<AppEnv>();

settingsRoutes.get("/", async (c) => {
  const row = await c.env.DB.prepare("SELECT settings FROM users WHERE id = ?").bind(c.get("user").id).first<{ settings: string | null }>();
  return c.json({ settings: parseSettings(row?.settings ?? null) });
});

settingsRoutes.put("/", async (c) => {
  const settings = await readJson(c, userSettingsSchema);
  await c.env.DB.prepare("UPDATE users SET settings = ? WHERE id = ?").bind(JSON.stringify(settings), c.get("user").id).run();
  return c.json({ settings });
});
