import { SELF } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BOT_COMMANDS, escapeHtml, notifyNewUser, sendDailySummary, type TelegramEnv } from "../src/worker/services/telegram";
import { circle, createPost, newUser } from "./helpers";

const ADMIN = 4242; // TELEGRAM_CHAT_ID in vitest.config.ts

afterEach(() => vi.restoreAllMocks());

function webhook(text: string, chatId = ADMIN, secret = "segreto-di-prova") {
  return SELF.fetch("https://aura.test/api/telegram/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret },
    body: JSON.stringify({ update_id: 1, message: { message_id: 1, chat: { id: chatId, type: "private" }, text } }),
  });
}

async function reply(text: string, chatId = ADMIN) {
  const res = await webhook(text, chatId);
  expect(res.status).toBe(200);
  return (await res.json()) as { method?: string; chat_id?: number; text?: string; parse_mode?: string };
}

describe("bot Telegram", () => {
  it("senza il segreto giusto il webhook non esiste", async () => {
    expect((await webhook("/stato", ADMIN, "sbagliato")).status).toBe(404);
    const res = await SELF.fetch("https://aura.test/api/telegram/webhook", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(res.status).toBe(404);
  });

  it("chi non è l'amministratore può solo chiedere /id", async () => {
    const id = await reply("/id", 999);
    expect(id.text).toContain("999");
    expect(id.chat_id).toBe(999);
    const denied = await reply("/stato", 999);
    expect(denied.text).toContain("non è autorizzata");
    expect(denied.text).toContain("<code>999</code>");
    expect((await reply("ciao", 999)).method).toBeUndefined();
  });

  it("/stato conta utenti e post", async () => {
    const [a, b] = await circle(2);
    await createPost(a!, b!.id, "100");
    const res = await reply("/stato");
    expect(res.method).toBe("sendMessage");
    expect(res.chat_id).toBe(ADMIN);
    expect(res.parse_mode).toBe("HTML");
    expect(res.text).toMatch(/Utenti:<\/b> \d+/);
    expect(res.text).toContain("Post:");
  });

  it("/utenti mostra gli ultimi iscritti, protetti per l'HTML", async () => {
    const u = await newUser();
    await env.DB.prepare("UPDATE users SET display_name = ? WHERE id = ?").bind("<b>Mario & co</b>", u.id).run();
    const res = await reply("/utenti 3");
    expect(res.text).toContain(`@${u.username}`);
    expect(res.text).toContain("&lt;b&gt;Mario &amp; co&lt;/b&gt;");
  });

  it("/utente dà la scheda, anche con la @ e il nome del bot nel comando", async () => {
    const [a, b] = await circle(2);
    await createPost(a!, b!.id, "250");
    const res = await reply(`/utente@AuraBot @${b!.username}`);
    expect(res.text).toContain(`@${b!.username}`);
    expect(res.text).toContain("+250");
    expect(res.text).toContain("Amici: 1");
    expect((await reply("/utente @nessuno_cosi_xyz")).text).toContain("Nessun utente");
  });

  it("/classifica e /post rispondono", async () => {
    const [a, b] = await circle(2);
    await createPost(a!, b!.id, "-30", { body: "ha rovesciato il caffè" });
    expect((await reply("/classifica")).text).toContain("Classifica");
    expect((await reply("/post")).text).toContain("ha rovesciato il caffè");
    expect((await reply("/boh")).text).toContain("non riconosciuto");
  });

  it("i messaggi senza testo non hanno risposta", async () => {
    const res = await SELF.fetch("https://aura.test/api/telegram/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "segreto-di-prova" },
      body: JSON.stringify({ update_id: 2, message: { chat: { id: ADMIN } } }),
    });
    expect(await res.json()).toEqual({ ok: true });
  });

  it("avvisa dei nuovi utenti e manda il riepilogo, solo con il token", async () => {
    const calls: Array<{ url: string; body: { chat_id: string; text: string } }> = [];
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      calls.push({ url: String(input), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ ok: true }));
    });
    const off = env as TelegramEnv;
    await notifyNewUser(off, { username: "x", displayName: "X" });
    expect(spy).not.toHaveBeenCalled();

    const on = { ...env, TELEGRAM_BOT_TOKEN: "123:abc" } as TelegramEnv;
    await notifyNewUser(on, { username: "nuovo", displayName: "Nuovo <3" });
    await sendDailySummary(on);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(calls[0]!.body.chat_id).toBe("4242");
    expect(calls[0]!.body.text).toContain("Nuovo &lt;3 (@nuovo)");
    expect(calls[1]!.body.text).toContain("Riepilogo");
  });

  it("escapeHtml e l'elenco dei comandi", () => {
    expect(escapeHtml("a<b>&c")).toBe("a&lt;b&gt;&amp;c");
    expect(BOT_COMMANDS.map((c) => c.command)).toContain("utenti");
  });
});
