#!/usr/bin/env node
// Collega il bot Telegram di monitoraggio al Worker (da lanciare una volta, o se cambi token o segreto).
//
//   TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... node scripts/telegram-webhook.mjs
//
// Facoltativo: APP_URL (predefinito: l'indirizzo di produzione).
// Imposta il webhook su <APP_URL>/api/telegram/webhook e l'elenco dei comandi mostrato da Telegram.

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const appUrl = (process.env.APP_URL ?? "https://auratracker.fredduzinthahouse.workers.dev").replace(/\/$/, "");

if (!token || !secret) {
  console.error("Servono TELEGRAM_BOT_TOKEN e TELEGRAM_WEBHOOK_SECRET (gli stessi salvati come segreti del Worker).");
  process.exit(1);
}

// Tenuto allineato con BOT_COMMANDS in src/worker/services/telegram.ts.
const commands = [
  { command: "stato", description: "Numeri dell'app: utenti, post, attività" },
  { command: "utenti", description: "Ultimi iscritti (es. /utenti 20)" },
  { command: "utente", description: "Scheda di un utente (es. /utente @mario)" },
  { command: "classifica", description: "Le 10 aure più alte e le 3 più basse" },
  { command: "post", description: "Ultimi post pubblicati" },
  { command: "id", description: "Il chat id di questa chat" },
  { command: "aiuto", description: "Elenco dei comandi" },
];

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
  allowed_updates: ["message"],
  drop_pending_updates: true,
});
await call("setMyCommands", { commands });
console.log(`Fatto: @${me.username} risponde su ${appUrl}/api/telegram/webhook`);
