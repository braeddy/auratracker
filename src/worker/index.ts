import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { secureHeaders } from "hono/secure-headers";
import { errorBody, handleError } from "./lib/errors";
import { requireAuth } from "./middleware/auth";
import { authRoutes } from "./routes/auth";
import { groupRoutes, inviteRoutes } from "./routes/groups";
import { meRoutes } from "./routes/me";
import { notificationRoutes } from "./routes/notifications";
import { groupPostRoutes, postRoutes } from "./routes/posts";
import { commentRoutes, postSocialRoutes } from "./routes/social";
import { statsRoutes } from "./routes/stats";
import { closeExpiredPosts } from "./services/voting";
import type { AppEnv } from "./types";

const app = new Hono<AppEnv>().basePath("/api");

app.use(secureHeaders());
// Blocca le richieste di scrittura provenienti da altri siti (controllo dell'header Origin).
app.use(csrf());
app.use(async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

app.get("/health", async (c) => {
  const row = await c.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
  return c.json({ ok: row?.ok === 1 });
});

app.route("/auth", authRoutes);

// Da qui in poi serve una sessione valida.
app.use("*", requireAuth);
app.route("/me", meRoutes);
app.route("/groups/:groupId/posts", groupPostRoutes);
app.route("/groups", statsRoutes);
app.route("/groups", groupRoutes);
app.route("/posts", postRoutes);
app.route("/posts", postSocialRoutes);
app.route("/comments", commentRoutes);
app.route("/notifications", notificationRoutes);
app.route("/invites", inviteRoutes);

app.notFound((c) => c.json(errorBody("NOT_FOUND", "Endpoint non trovato."), 404));
app.onError(handleError);

export default {
  fetch: app.fetch,
  // Cron Trigger (ogni 5 minuti): chiude le votazioni scadute e pulisce le sessioni vecchie.
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      (async () => {
        const now = Date.now();
        const result = await closeExpiredPosts(env.DB, { now, limit: 500 });
        await env.DB.batch([
          env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
          env.DB.prepare("DELETE FROM login_attempts WHERE window_start <= ?").bind(now - 24 * 60 * 60 * 1000),
        ]);
        console.log(`Cron: ${result.closed} votazioni chiuse su ${result.checked} scadute`);
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
