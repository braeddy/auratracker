import { expireAwaitingPosts } from "./services/mediaConsent";
import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { secureHeaders } from "hono/secure-headers";
import { clientErrorSchema } from "../shared/schemas";
import { appUpdateInfo, wellKnown } from "./lib/app-config";
import { ApiError, errorBody, handleError } from "./lib/errors";
import { bearerToken, loadSession } from "./lib/session";
import { hitLimit } from "./lib/ratelimit";
import { readJson } from "./lib/validate";
import { requireAuth } from "./middleware/auth";
import { adminRoutes } from "./routes/admin";
import { authRoutes } from "./routes/auth";
import { fileRoutes, uploadRoutes } from "./routes/files";
import { groupRoutes, inviteRoutes } from "./routes/groups";
import { meRoutes } from "./routes/me";
import { notificationRoutes } from "./routes/notifications";
import { pushRoutes, settingsRoutes } from "./routes/push";
import { feedRoutes, postRoutes } from "./routes/posts";
import { commentRoutes, postSocialRoutes } from "./routes/social";
import { friendRoutes, userRoutes } from "./routes/friends";
import { leaderboardRoutes, statsRoutes, userProfileRoutes } from "./routes/stats";
import { seasonRoutes } from "./routes/seasons";
import { reportRoutes } from "./routes/reports";
import { inviteInfo } from "./services/invites";
import { reportClientError } from "./services/clientErrors";
import { flushPush } from "./services/push";
import { cleanupOrphanUploads } from "./services/uploads";
import { cleanOldVideo } from "./services/videoClean";
import { retryPhotoChecks } from "./services/photoCheck";
import { applyPendingContributions } from "./services/contributions";
import { runSeasons } from "./services/season";
import {
  DAILY_SUMMARY_CRON,
  ensureBotSetup,
  handleBotUpdate,
  markCronRun,
  messageBody,
  recordError,
  sameSecret,
  sendDailySummary,
  sendTelegramTo,
  telegramApi,
  type BotAction,
  type TelegramEnv,
  type TelegramUpdate,
} from "./services/telegram";
import type { AppEnv } from "./types";

const app = new Hono<AppEnv>().basePath("/api");

app.use(secureHeaders());
// Blocca le richieste di scrittura provenienti da altri siti (controllo dell'header Origin).
// Non per l'app mobile (dalla 2.13.0): non manda Origin e si autentica con Authorization: Bearer,
// un header che un altro sito non può aggiungere senza un preflight CORS (che qui non passa).
// loadSession, con l'header Authorization, ignora il cookie: niente scorciatoie per chi ha solo il cookie.
const csrfCheck = csrf();
app.use((c, next) => (bearerToken(c) !== null ? next() : csrfCheck(c, next)));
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

// Ultima versione pubblicata: la webapp la confronta con la propria per capire se deve aggiornarsi.
// `app` (dalla 2.36.0): versione minima dell'app mobile (APP_MIN_VERSION in wrangler.jsonc) e link agli store.
app.get("/version", (c) =>
  c.json({
    version: typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev",
    build: typeof __BUILD_TIME__ !== "undefined" ? __BUILD_TIME__ : "dev",
    app: appUpdateInfo(c.env),
  }),
);

// Errori dell'app e del sito (dalla 2.36.0): senza accesso, perché possono capitare anche prima.
app.post("/client-error", async (c) => {
  await reportClientError(c.env, c.req.header("cf-connecting-ip") ?? "local", await readJson(c, clientErrorSchema));
  return c.json({ ok: true });
});

// Il link d'invito auratracker.it/i/<codice> (dalla 2.36.0): si apre anche senza account.
app.get("/invite/:code", async (c) => {
  if (await hitLimit(c.env.DB, `invite:${c.req.header("cf-connecting-ip") ?? "local"}`, 60, 10 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const viewer = await loadSession(c);
  return c.json(await inviteInfo(c.env.DB, c.req.param("code"), viewer?.id ?? null));
});

app.route("/auth", authRoutes);

// Webhook del bot Telegram di monitoraggio: lo chiama solo Telegram, con il segreto nell'header.
// La risposta parte con una chiamata a sendMessage (così gli errori di Telegram finiscono nei log);
// solo senza token la si mette nel corpo della risposta al webhook.
app.post("/telegram/webhook", async (c) => {
  const env = c.env as TelegramEnv;
  const secret = c.req.header("x-telegram-bot-api-secret-token") ?? "";
  if (!env.TELEGRAM_WEBHOOK_SECRET || !sameSecret(secret, env.TELEGRAM_WEBHOOK_SECRET.trim())) {
    return c.json(errorBody("NOT_FOUND", "Endpoint non trovato."), 404);
  }
  let update: TelegramUpdate;
  try {
    update = await c.req.json<TelegramUpdate>();
  } catch {
    return c.json({ ok: true });
  }
  // Webhook (anche i tocchi sui pulsanti, dalla 2.3.0) ed elenco dei comandi: li riallinea il bot da solo, una volta per deploy.
  c.executionCtx.waitUntil(ensureBotSetup(env, c.req.url));
  const action = await handleBotUpdate(env, update).catch((err): BotAction | null => {
    console.error("Telegram: comando fallito", err);
    if (update.callback_query) return { kind: "button", callbackId: update.callback_query.id, toast: "Qualcosa è andato storto, riprova." };
    if (update.message) return { kind: "message", chatId: update.message.chat.id, reply: { text: "Qualcosa è andato storto, riprova." } };
    return null;
  });
  if (!action) return c.json({ ok: true });
  if (action.kind === "button") {
    // La scheda si aggiorna con editMessageText; l'avviso breve parte come risposta al webhook.
    if (action.edit) {
      await telegramApi(env, "editMessageText", { ...messageBody(action.edit.chatId, action.edit.reply), message_id: action.edit.messageId });
    }
    return c.json({ method: "answerCallbackQuery", callback_query_id: action.callbackId, text: action.toast });
  }
  if (env.TELEGRAM_BOT_TOKEN && (await sendTelegramTo(env, action.chatId, action.reply.text, action.reply.keyboard))) return c.json({ ok: true });
  return c.json({ method: "sendMessage", ...messageBody(action.chatId, action.reply) });
});

// Da qui in poi serve una sessione valida.
app.use("*", requireAuth);
app.route("/me", meRoutes);
// Dashboard admin (dalla 2.8.0): solo gli username in ADMIN_USERNAMES, per gli altri 404.
app.route("/admin", adminRoutes);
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
app.route("/leaderboard", leaderboardRoutes);
app.route("/seasons", seasonRoutes);
app.route("/friends", friendRoutes);
app.route("/feed", feedRoutes);
app.route("/reports", reportRoutes);
app.route("/me/settings", settingsRoutes);

app.notFound((c) => c.json(errorBody("NOT_FOUND", "Endpoint non trovato."), 404));
app.onError(handleError);

export default {
  fetch: (request, env, ctx) => wellKnown(env, new URL(request.url).pathname) ?? app.fetch(request, env, ctx),
  // Cron Trigger (ogni 5 minuti): chiude le votazioni scadute e pulisce le sessioni vecchie.
  async scheduled(controller, env, ctx) {
    // Riepilogo del mattino per il bot Telegram: un cron a parte, solo quello.
    if (controller.cron === DAILY_SUMMARY_CRON) {
      ctx.waitUntil(
        sendDailySummary(env).catch(async (err) => {
          console.error("Telegram: riepilogo fallito", err);
          await recordError(env, "cron riepilogo", err);
        }),
      );
      return;
    }
    ctx.waitUntil(
      (async () => {
        const now = Date.now();
        // Aggiunte di aura non ancora sommate (per es. i voti dei post vecchi rimasti aperti alla 0009).
        const applied = await applyPendingContributions(env.DB);
        // Fine della stagione (dalla 2.27.0): risultati, post chiusi, aura a 0; poi bilanci e push.
        const closedSeason = await runSeasons(env, now);
        if (closedSeason !== null) console.log(`Cron: stagione ${closedSeason} chiusa`);
        await env.DB.batch([
          env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
          env.DB.prepare("DELETE FROM account_tokens WHERE expires_at <= ?").bind(now),
          env.DB.prepare("DELETE FROM login_attempts WHERE window_start <= ?").bind(now - 24 * 60 * 60 * 1000),
        ]);
        const orphans = await cleanupOrphanUploads(env.DB, env.BUCKET, now);
        // Post in attesa da 7 giorni (dalla 2.23.0): chi non ha risposto conta come un no, escono senza foto.
        const expired = await expireAwaitingPosts(env, now, (p) => ctx.waitUntil(p));
        await flushPush(env, now);
        await markCronRun(env.DB, now);
        console.log(`Cron: ${applied} aggiunte di aura sommate, ${orphans} foto inutilizzate eliminate, ${expired} post in attesa usciti senza foto`);
        // Foto passate mentre il controllo automatico era fermo (dalla 2.36.0).
        const checked = await retryPhotoChecks(env, now, (p) => ctx.waitUntil(p));
        if (checked) console.log(`Cron: ricontrollate ${checked} foto`);
        // Per ultimo, perché è il lavoro più lungo: un video di prima della 2.36.0 per volta, via i metadati.
        if (await cleanOldVideo(env)) console.log("Cron: ripulito un video dai metadati");
      })().catch(async (err) => {
        console.error("Cron fallito", err);
        await recordError(env, "cron */5", err);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
