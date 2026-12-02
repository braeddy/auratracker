import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { secureHeaders } from "hono/secure-headers";
import { errorBody, handleError } from "./lib/errors";
import { requireAuth } from "./middleware/auth";
import { authRoutes } from "./routes/auth";
import { groupRoutes, inviteRoutes } from "./routes/groups";
import { meRoutes } from "./routes/me";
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
app.route("/groups", groupRoutes);
app.route("/invites", inviteRoutes);

app.notFound((c) => c.json(errorBody("NOT_FOUND", "Endpoint non trovato."), 404));
app.onError(handleError);

export default {
  fetch: app.fetch,
} satisfies ExportedHandler<Env>;
