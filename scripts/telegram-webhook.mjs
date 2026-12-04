#!/usr/bin/env node
// Collega il bot Telegram di monitoraggio al Worker (da lanciare una volta, o se cambi token o segreto).
//
//   TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... node scripts/telegram-webhook.mjs
//
// Facoltativo: APP_URL (predefinito: l'indirizzo di produzione).
// Imposta il webhook su <APP_URL>/api/telegram/webhook e l'elenco dei comandi mostrato da Telegram.

import { readFileSync } from "node:fs";

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const appUrl = (process.env.APP_URL ?? "https://auratracker.fredduzinthahouse.workers.dev").replace(/\/$/, "");

if (!token || !secret) {
  console.error("Servono TELEGRAM_BOT_TOKEN e TELEGRAM_WEBHOOK_SECRET (gli stessi salvati come segreti del Worker).");
  process.exit(1);
}

// I comandi si leggono da BOT_COMMANDS in src/worker/services/telegram.ts (un elenco solo).
// (Il bot li riallinea anche da solo, a ogni /aiuto e a ogni riepilogo del mattino.)
const source = readFileSync(new URL("../src/worker/services/telegram.ts", import.meta.url), "utf8");
const block = source.slice(source.indexOf("export const BOT_COMMANDS"), source.indexOf("] as const;"));
const commands = [...block.matchAll(/\{ command: "([^"]+)", description: "([^"]+)" \}/g)].map(([, command, description]) => ({ command, description }));
if (!commands.length) throw new Error("Elenco dei comandi non trovato in telegram.ts");

async function call(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}

const me = await call("getMe", {});
await call("setWebhook", {
  url: `${appUrl}/api/telegram/webhook`,
  secret_token: secret,
  allowed_updates: ["message", "callback_query"], // come WEBHOOK_UPDATES in telegram.ts
  drop_pending_updates: true,
});
await call("setMyCommands", { commands });
console.log(`Fatto: @${me.username} risponde su ${appUrl}/api/telegram/webhook`);
