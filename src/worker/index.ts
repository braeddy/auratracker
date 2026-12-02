import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { secureHeaders } from "hono/secure-headers";
import { errorBody, handleError } from "./lib/errors";
import { requireAuth } from "./middleware/auth";
import { authRoutes } from "./routes/auth";
import { fileRoutes, uploadRoutes } from "./routes/files";
import { groupRoutes, inviteRoutes } from "./routes/groups";
import { meRoutes } from "./routes/me";
import { notificationRoutes } from "./routes/notifications";
import { pushRoutes, settingsRoutes } from "./routes/push";
import { feedRoutes, postRoutes } from "./routes/posts";
import { commentRoutes, postSocialRoutes } from "./routes/social";
import { friendRoutes, userRoutes } from "./routes/friends";
import { statsRoutes, userProfileRoutes } from "./routes/stats";
import { catchUpLegacyPosts } from "./services/legacy";
import { flushPush } from "./services/push";
import { cleanupOrphanUploads } from "./services/uploads";
import { closeExpiredPosts } from "./services/voting";
import type { AppEnv } from "./types";

const app = new Hono<AppEnv>().basePath("/api");

app.use(secureHeaders());
// Blocca le richieste di scrittura provenienti da altri siti (controllo dell'header Origin).
app.use(csrf());
app.use(async (c, next) => {
  await next();
  // Le notifiche create da questa richiesta partono come push in background (non rallenta la risposta).
  if (!c.req.path.startsWith("/api/files/")) {
    c.executionCtx.waitUntil(flushPush(c.env).catch((err) => console.error("Invio push fallito", err)));
  }
  // Dati personali: mai in cache. (I file in /api/files impostano la loro politica.)
  if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");
});

app.get("/health", async (c) => {
  const row = await c.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
  return c.json({ ok: row?.ok === 1 });
});

// Ultima versione pubblicata: l'app la confronta con la propria per capire se deve aggiornarsi.
app.get("/version", (c) =>
  c.json({
    version: typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev",
    build: typeof __BUILD_TIME__ !== "undefined" ? __BUILD_TIME__ : "dev",
  }),
);

app.route("/auth", authRoutes);

// Da qui in poi serve una sessione valida.
app.use("*", requireAuth);
app.route("/me", meRoutes);
app.route("/groups", statsRoutes);
app.route("/groups", groupRoutes);
app.route("/posts", postRoutes);
app.route("/posts", postSocialRoutes);
app.route("/comments", commentRoutes);
app.route("/notifications", notificationRoutes);
app.route("/invites", inviteRoutes);
app.route("/uploads", uploadRoutes);
app.route("/files", fileRoutes);
app.route("/push", pushRoutes);
app.route("/users", userRoutes);
app.route("/users", userProfileRoutes);
app.route("/friends", friendRoutes);
app.route("/feed", feedRoutes);
app.route("/me/settings", settingsRoutes);

app.notFound((c) => c.json(errorBody("NOT_FOUND", "Endpoint non trovato."), 404));
app.onError(handleError);

export default {
  fetch: app.fetch,
  // Cron Trigger (ogni 5 minuti): chiude le votazioni scadute e pulisce le sessioni vecchie.
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      (async () => {
        const now = Date.now();
        // Post nati nelle vecchie tabelle dei gruppi durante il deploy della migrazione 0007.
        await catchUpLegacyPosts(env.DB, now);
        const result = await closeExpiredPosts(env.DB, { now, limit: 500 });
        await env.DB.batch([
          env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
          env.DB.prepare("DELETE FROM login_attempts WHERE window_start <= ?").bind(now - 24 * 60 * 60 * 1000),
        ]);
        const orphans = await cleanupOrphanUploads(env.DB, env.BUCKET, now);
        await flushPush(env, now);
        console.log(`Cron: ${result.closed} votazioni chiuse su ${result.checked} scadute, ${orphans} foto inutilizzate eliminate`);
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
