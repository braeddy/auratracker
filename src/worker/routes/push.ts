import { Hono } from "hono";
import { pushSubscriptionSchema, userSettingsSchema } from "../../shared/schemas";
import { ApiError } from "../lib/errors";
import { hitLimit } from "../lib/ratelimit";
import { readJson } from "../lib/validate";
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
