import { SELF } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BOT_COMMANDS, adminChatIds, escapeHtml, handleUpdate, isMilestone, markCronRun, notifyNewUser, recordError, romeMidnight, sendDailySummary, type TelegramEnv } from "../src/worker/services/telegram";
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
    // Il riepilogo riallinea anche l'elenco dei comandi (setMyCommands), poi scrive.
    expect(calls.map((c) => c.url.split("/").pop())).toEqual(["sendMessage", "setMyCommands", "sendMessage"]);
    calls.splice(1, 1);
    expect(calls[0]!.url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(calls[0]!.body.chat_id).toBe("4242");
    expect(calls[0]!.body.text).toContain("Nuovo &lt;3 (@nuovo)");
    expect(calls[1]!.body.text).toContain("Riepilogo");
  });

  it("più chat autorizzate: avvisi a tutte, comandi da tutte; TELEGRAM_CHAT_IDS sostituisce il segreto", async () => {
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      sent.push(String(JSON.parse(String(init?.body)).chat_id));
      return new Response(JSON.stringify({ ok: true }));
    });
    const on = { ...env, TELEGRAM_BOT_TOKEN: "123:abc", TELEGRAM_CHAT_ID: "4242", TELEGRAM_CHAT_IDS: "-5507165025, -77,-77" } as TelegramEnv;
    expect(adminChatIds(on)).toEqual(["-5507165025", "-77"]);
    await notifyNewUser(on, { username: "nuovo", displayName: "Nuovo" });
    expect(sent.sort()).toEqual(["-5507165025", "-77"]);

    const update = (id: number) => ({ message: { chat: { id }, text: "/stato" } });
    expect(await handleUpdate(on, update(-5507165025))).toContain("Stato di AuraTracker");
    expect(await handleUpdate(on, update(-77))).toContain("Stato di AuraTracker");
    // La vecchia chat del segreto non conta più.
    expect(await handleUpdate(on, update(4242))).toContain("non è autorizzata");

    // Con TELEGRAM_CHAT_IDS vuota vale il segreto, anche con più id.
    expect(adminChatIds({ ...on, TELEGRAM_CHAT_IDS: " ", TELEGRAM_CHAT_ID: "4242, -77" } as TelegramEnv)).toEqual(["4242", "-77"]);
  });

  it("escapeHtml e l'elenco dei comandi", () => {
    expect(escapeHtml("a<b>&c")).toBe("a&lt;b&gt;&amp;c");
    expect(BOT_COMMANDS.map((c) => c.command)).toContain("utenti");
  });

  it("/settimana mostra sette giorni e i totali", async () => {
    const [a, b] = await circle(2);
    await createPost(a!, b!.id, "10");
    const text = (await reply("/settimana")).text!;
    expect(text).toContain("<pre>");
    const lines = text.split("\n").filter((l) => /^\S+ \d{2}\/\d{2}/.test(l));
    expect(lines).toHaveLength(7);
    expect(text).toMatch(/totale\s+\d+\s+[1-9]\d*/);
  });

  it("/attivi, /soli, /cerca e /gruppi", async () => {
    const [a, b] = await circle(2);
    await createPost(a!, b!.id, "10");
    const solo = await newUser();
    expect((await reply("/attivi")).text).toContain(`@${a!.username}`);
    const soli = (await reply("/soli")).text!;
    expect(soli).toContain(`@${solo.username}`);
    expect(soli).not.toContain(`@${a!.username}`);
    expect((await reply(`/cerca ${solo.username.slice(0, 8)}`)).text).toContain(`@${solo.username}`);
    expect((await reply("/cerca 100%_")).text).toContain("Nessun utente");
    expect((await reply("/cerca a")).text).toContain("almeno due lettere");
    await a!.post("/groups", { name: "Calcetto" });
    expect((await reply("/gruppi")).text).toContain("Calcetto");
  });

  it("/salute segnala il cron fermo, poi è contento", async () => {
    await env.DB.prepare("DELETE FROM monitor_state WHERE key = 'cron_last_run'").run();
    expect((await reply("/salute")).text).toContain("nessun giro registrato");
    await markCronRun(env.DB);
    const text = (await reply("/salute")).text!;
    expect(text).toMatch(/✅ Cron: ultimo giro \d+ min fa/);
    expect(text).toContain("Database");
  });

  it("gli errori non gestiti finiscono in /errori e avvisano una volta sola ogni 10 minuti", async () => {
    await env.DB.prepare("DELETE FROM monitor_state WHERE key = 'error_alert_at'").run();
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      sent.push(JSON.parse(String(init?.body)).text);
      return new Response(JSON.stringify({ ok: true }));
    });
    const on = { ...env, TELEGRAM_BOT_TOKEN: "123:abc" } as TelegramEnv;
    const now = Date.now();
    await recordError(on, "GET /api/feed", new Error("D1 <boom>"), now);
    await recordError(on, "GET /api/feed", new Error("di nuovo"), now + 1000);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("D1 &lt;boom&gt;");
    await recordError(on, "cron */5", new Error("più tardi"), now + 11 * 60 * 1000);
    expect(sent).toHaveLength(2);
    vi.restoreAllMocks();
    const text = (await reply("/errori")).text!;
    expect(text).toContain("più tardi");
    expect(text).toContain("di nuovo");
  });

  it("traguardi e mezzanotte italiana", () => {
    expect([10, 25, 100, 2000].every(isMilestone)).toBe(true);
    expect([11, 99, 1500].some(isMilestone)).toBe(false);
    // 3 dicembre 2026, 15:30 UTC = 16:30 a Roma → mezzanotte di Roma = 2 dicembre, 23:00 UTC
    expect(new Date(romeMidnight(Date.UTC(2026, 11, 3, 15, 30))).toISOString()).toBe("2026-12-02T23:00:00.000Z");
    // d'estate (UTC+2): 1 luglio 2026, 00:30 UTC = 2:30 a Roma → 30 giugno, 22:00 UTC
    expect(new Date(romeMidnight(Date.UTC(2026, 6, 1, 0, 30))).toISOString()).toBe("2026-06-30T22:00:00.000Z");
  });

  it("l'elenco dei comandi copre tutti i casi gestiti", async () => {
    for (const { command } of BOT_COMMANDS) {
      if (command === "utente" || command === "id") continue;
      expect((await reply(`/${command}`)).text).not.toContain("non riconosciuto");
    }
  });
});
