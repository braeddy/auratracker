/**
 * Dashboard admin (dalla 2.8.0): gli stessi dati e la stessa bacheca del bot Telegram, per una pagina dell'app.
 *
 * Solo per gli username in ADMIN_USERNAMES ("vars" di wrangler.jsonc, separati da virgola, senza @; con "=" l'account
 * Telegram collegato, vedi services/team.ts).
 * Per tutti gli altri ogni indirizzo qui sotto risponde come un endpoint che non esiste (404),
 * così non si scopre nemmeno che la dashboard c'è.
 */
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { adminLabelSchema, adminTaskCreateSchema, adminTaskUpdateSchema, resolveReportSchema } from "../../shared/schemas";
import type { AdminCommunity, AdminOverview, AdminUsers } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { readJson } from "../lib/validate";
import { appActor, isAdmin, teamMembers } from "../services/team";
import { addLabel, boardData, createTaskFromAdmin, deleteLabelById, deleteTaskFromAdmin, updateTaskFromAdmin, type Actor, type LabelError } from "../services/kanban";
import {
  errorsData,
  healthData,
  leaderboardData,
  lonelyData,
  mostActiveData,
  recentPostsData,
  recentUsersData,
  searchUsersData,
  statsData,
  userInfoData,
  weekData,
} from "../services/monitor";
import { countOpenReports, listReports, resolveReport } from "../services/reports";
import { splitLeaderboard } from "../services/telegram";
import type { AppEnv } from "../types";

const NOT_FOUND = () => new ApiError("NOT_FOUND", "Endpoint non trovato.");

const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  if (!isAdmin(c.env, c.get("user").username)) throw NOT_FOUND();
  await next();
});

export const adminRoutes = new Hono<AppEnv>();
adminRoutes.use("*", requireAdmin);

const actorOf = (c: { get: (k: "user") => AppEnv["Variables"]["user"] }): Actor => appActor(c.get("user"));

/** Serve solo a sapere se mostrare la voce «Dashboard admin» (per gli altri è 404). */
adminRoutes.get("/access", (c) => c.json({ admin: true }));

adminRoutes.get("/overview", async (c) => {
  const now = Date.now();
  const [stats, week, health, errors, openReports] = await Promise.all([
    statsData(c.env.DB, now),
    weekData(c.env.DB, now),
    healthData(c.env, now),
    errorsData(c.env.DB, 10),
    countOpenReports(c.env.DB),
  ]);
  const body: AdminOverview = {
    stats,
    week,
    health,
    errors,
    version: typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev",
    build: typeof __BUILD_TIME__ !== "undefined" ? __BUILD_TIME__ : "dev",
    openReports,
  };
  return c.json(body);
});

adminRoutes.get("/users", async (c) => {
  const [recent, active, lonely] = await Promise.all([recentUsersData(c.env.DB, 15), mostActiveData(c.env.DB), lonelyData(c.env.DB)]);
  const body: AdminUsers = { recent, active, lonely };
  return c.json(body);
});

adminRoutes.get("/users/search", async (c) => {
  const users = await searchUsersData(c.env.DB, c.req.query("q") ?? "");
  return c.json({ users: users ?? [], tooShort: users === null });
});

adminRoutes.get("/users/:username", async (c) => {
  const user = await userInfoData(c.env.DB, c.req.param("username"));
  if (!user) throw new ApiError("NOT_FOUND", "Utente non trovato.");
  return c.json({ user });
});

adminRoutes.get("/community", async (c) => {
  const [sorted, posts] = await Promise.all([leaderboardData(c.env.DB), recentPostsData(c.env.DB, 10)]);
  const body: AdminCommunity = { ...splitLeaderboard(sorted), posts };
  return c.json(body);
});

// --- Bacheca ------------------------------------------------------------------

adminRoutes.get("/board", async (c) => c.json(await boardData(c.env.DB, Date.now(), await teamMembers(c.env, c.env.DB))));

const taskId = (raw: string) => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError("NOT_FOUND", "Attività non trovata.");
  return id;
};

adminRoutes.post("/board/tasks", async (c) => {
  const input = await readJson(c, adminTaskCreateSchema);
  return c.json({ task: await createTaskFromAdmin(c.env.DB, input, actorOf(c)) }, 201);
});

adminRoutes.patch("/board/tasks/:id", async (c) => {
  const input = await readJson(c, adminTaskUpdateSchema);
  const task = await updateTaskFromAdmin(c.env.DB, taskId(c.req.param("id")), input, actorOf(c));
  if (!task) throw new ApiError("NOT_FOUND", "Attività non trovata: forse è stata eliminata.");
  return c.json({ task });
});

adminRoutes.delete("/board/tasks/:id", async (c) => {
  if (!(await deleteTaskFromAdmin(c.env.DB, taskId(c.req.param("id"))))) throw new ApiError("NOT_FOUND", "Attività non trovata.");
  return c.json({ ok: true });
});

const LABEL_ERRORS: Record<LabelError, string> = {
  invalid_name: "Il nome è una parola sola: lettere, numeri, - e _ (al massimo 24 caratteri).",
  is_priority: "È già il nome di una priorità: scegline un altro.",
  bad_emoji: "Come simbolo puoi mettere solo un'emoji.",
  exists: "C'è già un'etichetta con questo nome.",
  too_many: "Ci sono già 30 etichette: eliminane qualcuna.",
};

adminRoutes.post("/board/labels", async (c) => {
  const input = await readJson(c, adminLabelSchema);
  const res = await addLabel(c.env.DB, input.name, input.emoji, c.get("user").displayName, Date.now());
  if ("error" in res) {
    const status = res.error === "exists" ? "CONFLICT" : "VALIDATION";
    throw new ApiError(status, LABEL_ERRORS[res.error], res.error === "bad_emoji" ? { emoji: LABEL_ERRORS[res.error] } : { name: LABEL_ERRORS[res.error] });
  }
  return c.json({ label: res.label }, 201);
});

adminRoutes.delete("/board/labels/:id", async (c) => {
  if (!(await deleteLabelById(c.env.DB, taskId(c.req.param("id"))))) throw new ApiError("NOT_FOUND", "Etichetta non trovata.");
  return c.json({ ok: true });
});

// --- Segnalazioni (dalla 2.16.0) ------------------------------------------------------------------------

/** GET /api/admin/reports?stato=aperte|chiuse — le aperte dalla più vecchia, le chiuse dalla più recente. */
adminRoutes.get("/reports", async (c) => c.json({ reports: await listReports(c.env.DB, c.req.query("stato") !== "chiuse") }));

/** POST /api/admin/reports/:id { action: remove | delete_account | dismiss } */
adminRoutes.post("/reports/:id", async (c) => {
  const { action } = await readJson(c, resolveReportSchema);
  const me = c.get("user");
  await resolveReport(c.env, c.req.param("id"), action, { id: me.id, displayName: me.displayName }, (p) => c.executionCtx.waitUntil(p));
  return c.json({ ok: true });
});
