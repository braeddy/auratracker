import { SELF } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BOT_COMMANDS, ensureBotSetup, handleBotUpdate, sendDailySummary, type TelegramEnv } from "../src/worker/services/telegram";

const ADMIN = 4242; // TELEGRAM_CHAT_ID in vitest.config.ts
const MARCO = { id: 11, first_name: "Marco", username: "marco" };
const ANNA = { id: 22, first_name: "Anna" };

afterEach(() => vi.restoreAllMocks());

type Body = {
  method?: string;
  chat_id?: number;
  text?: string;
  reply_markup?: { inline_keyboard: Array<Array<{ text: string; callback_data: string }>> };
  callback_query_id?: string;
};

function post(update: unknown) {
  return SELF.fetch("https://aura.test/api/telegram/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "segreto-di-prova" },
    body: JSON.stringify({ update_id: 1, ...(update as object) }),
  });
}

async function say(text: string, from: object = MARCO, chatId = ADMIN): Promise<Body> {
  const res = await post({ message: { message_id: 1, chat: { id: chatId, type: "group" }, from, text } });
  expect(res.status).toBe(200);
  return res.json();
}

async function press(data: string, from: object = ANNA, chatId = ADMIN): Promise<Body> {
  const res = await post({ callback_query: { id: "cb1", from, data, message: { message_id: 5, chat: { id: chatId } } } });
  expect(res.status).toBe(200);
  return res.json();
}

async function newTask(title: string, from: object = MARCO) {
  const card = await say(`/nuovo ${title}`, from);
  const id = Number(/#(\d+)/.exec(card.text!)![1]);
  return { id, card };
}

const status = async (id: number) =>
  env.DB.prepare("SELECT status, assignee_name, deleted_at FROM kanban_tasks WHERE id = ?")
    .bind(id)
    .first<{ status: string; assignee_name: string | null; deleted_at: number | null }>();

const buttons = (b: Body) => b.reply_markup?.inline_keyboard.flat().map((x) => x.callback_data) ?? [];

describe("bacheca del team", () => {
  it("/nuovo aggiunge in «Da fare» con i pulsanti, e il titolo è protetto per l'HTML", async () => {
    const { id, card } = await newTask("Sistemare <b>login</b> & co");
    expect(card.method).toBe("sendMessage");
    expect(card.text).toContain("📋");
    expect(card.text).toContain("Sistemare &lt;b&gt;login&lt;/b&gt; &amp; co");
    expect(card.text).toContain("Aggiunta da Marco");
    expect(buttons(card)).toEqual([`k:take:${id}`, `k:done:${id}`]);
    expect((await status(id))!.status).toBe("todo");

    expect((await say("/nuovo")).text).toContain("Scrivi l'attività");
    expect((await say(`/nuovo ${"x".repeat(201)}`)).text).toContain("Al massimo 200");
  });

  it("/prendo, /fatto e /lascio spostano l'attività col nome di chi scrive", async () => {
    const { id } = await newTask("Icone nuove");
    const taken = await say(`/prendo ${id}`, ANNA);
    expect(taken.text).toContain("In corso · Anna");
    expect(await status(id)).toMatchObject({ status: "doing", assignee_name: "Anna" });
    expect(buttons(taken)).toContain(`k:drop:${id}`);

    const done = await say(`/fatto #${id}`, ANNA);
    expect(done.text).toContain("Fatto · Anna");
    expect(buttons(done)).toEqual([`k:reopen:${id}`]);

    await say(`/lascio ${id}`);
    expect(await status(id)).toMatchObject({ status: "todo", assignee_name: null });

    // «Fatto» su un'attività senza nome: il nome è di chi l'ha fatta.
    await say(`/fatto ${id}`, { id: 33, username: "luca" });
    expect(await status(id)).toMatchObject({ status: "done", assignee_name: "@luca" });

    expect((await say("/prendo")).text).toContain("Scrivi il numero");
    expect((await say("/prendo 999999")).text).toContain("non trovata");
  });

  it("i pulsanti spostano l'attività, rispondono con un avviso e aggiornano la scheda", async () => {
    const { id } = await newTask("Pulsanti");
    const calls: Array<{ method: string; body: Record<string, unknown> }> = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      calls.push({ method: String(input).split("/").pop()!, body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ ok: true }));
    });
    const on = { ...env, TELEGRAM_BOT_TOKEN: "123:abc" } as TelegramEnv;
    const action = await handleBotUpdate(on, {
      callback_query: { id: "cb", from: ANNA, data: `k:take:${id}`, message: { message_id: 5, chat: { id: ADMIN } } },
    });
    expect(action).toMatchObject({ kind: "button", callbackId: "cb", toast: `#${id} è tua 🔨`, edit: { chatId: ADMIN, messageId: 5 } });
    expect(await status(id)).toMatchObject({ status: "doing", assignee_name: "Anna" });
    vi.restoreAllMocks();

    // Dal webhook (senza token): l'avviso parte come risposta.
    const res = await press(`k:done:${id}`);
    expect(res).toMatchObject({ method: "answerCallbackQuery", callback_query_id: "cb1", text: `#${id} fatta ✅` });
    expect((await status(id))!.status).toBe("done");
    await press(`k:reopen:${id}`);
    expect(await status(id)).toMatchObject({ status: "todo", assignee_name: null });
    expect(calls).toHaveLength(0);
  });

  it("da una chat non autorizzata né comandi né pulsanti", async () => {
    const { id } = await newTask("Segreta");
    expect((await say("/bacheca", MARCO, 999)).text).toContain("non è autorizzata");
    expect((await say("/nuovo intruso", MARCO, 999)).text).toContain("non è autorizzata");
    const res = await press(`k:take:${id}`, ANNA, 999);
    expect(res.text).toContain("non è autorizzata");
    expect((await status(id))!.status).toBe("todo");
    expect((await press("k:boh:1")).text).toContain("non valido");
  });

  it("/bacheca mostra le tre colonne; le finite da più di 7 giorni spariscono", async () => {
    const a = await newTask("Da fare uno");
    const b = await newTask("In corso due");
    const c = await newTask("Fatta tre");
    const old = await newTask("Fatta vecchia");
    await say(`/prendo ${b.id}`, ANNA);
    await say(`/fatto ${c.id}`);
    await say(`/fatto ${old.id}`);
    await env.DB.prepare("UPDATE kanban_tasks SET done_at = ? WHERE id = ?").bind(Date.now() - 8 * 24 * 3600 * 1000, old.id).run();

    const board = (await say("/bacheca")).text!;
    const todo = board.indexOf("Da fare</b>");
    const doing = board.indexOf("In corso</b>");
    const done = board.indexOf("Fatto negli ultimi 7 giorni");
    expect(todo).toBeGreaterThan(-1);
    expect(board.indexOf(`/a${a.id} Da fare uno`)).toBeGreaterThan(todo);
    expect(board.indexOf(`/a${b.id} In corso due · <i>Anna</i>`)).toBeGreaterThan(doing);
    expect(board.indexOf(`/a${c.id} Fatta tre · <i>Marco</i>`)).toBeGreaterThan(done);
    expect(board).not.toContain("Fatta vecchia");

    // Il tocco su /a<numero> mostra la scheda con i pulsanti.
    expect(buttons(await say(`/a${a.id}`))).toEqual([`k:take:${a.id}`, `k:done:${a.id}`]);
    expect((await say(`/a${old.id}`)).text).toContain("Fatta vecchia");
  });

  it("/assegna e /elimina", async () => {
    const { id } = await newTask("Da dare");
    expect((await say(`/assegna ${id} @giulia`)).text).toContain("In corso · @giulia");
    expect((await say("/assegna 7")).text).toContain("Scrivi il numero e a chi");
    expect((await say(`/elimina ${id}`)).text).toContain("Eliminata: #");
    expect((await status(id))!.deleted_at).not.toBeNull();
    expect((await say(`/a${id}`)).text).toContain("non trovata");
    expect((await press(`k:take:${id}`)).text).toContain("non trovata");
    expect((await say("/bacheca")).text).not.toContain("Da dare");
  });

  it("il riepilogo del mattino conta la bacheca; webhook e comandi si riallineano una volta sola", async () => {
    await newTask("Per il riepilogo");
    const calls: Array<{ method: string; body: Record<string, unknown> }> = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      calls.push({ method: String(input).split("/").pop()!, body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ ok: true }));
    });
    const on = { ...env, TELEGRAM_BOT_TOKEN: "123:abc" } as TelegramEnv;
    await sendDailySummary(on);
    const summary = calls.find((c) => c.method === "sendMessage")!;
    expect(String(summary.body.text)).toMatch(/Bacheca:<\/b> \d+ da fare, \d+ in corso/);

    calls.length = 0;
    await ensureBotSetup(on, "https://aura.test/api/telegram/webhook?x=1");
    await ensureBotSetup(on, "https://aura.test/api/telegram/webhook");
    expect(calls.map((c) => c.method)).toEqual(["setWebhook", "setMyCommands"]);
    expect(calls[0]!.body).toMatchObject({
      url: "https://aura.test/api/telegram/webhook",
      secret_token: "segreto-di-prova",
      allowed_updates: ["message", "callback_query"],
    });
    const names = (calls[1]!.body.commands as Array<{ command: string }>).map((c) => c.command);
    expect(names).toEqual(expect.arrayContaining(["bacheca", "nuovo", "prendo", "fatto", "lascio", "assegna", "elimina", "stato"]));

    // Se l'elenco dei comandi cambia (un deploy nuovo), lo rimanda; se Telegram rifiuta, riprova la volta dopo.
    await env.DB.prepare("UPDATE monitor_state SET value = '[]' WHERE key = 'bot_commands'").run();
    vi.restoreAllMocks();
    calls.length = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      calls.push({ method: String(input).split("/").pop()!, body: JSON.parse(String(init?.body)) });
      return new Response("{}", { status: 500 });
    });
    await ensureBotSetup(on, "https://aura.test/api/telegram/webhook");
    await ensureBotSetup(on, "https://aura.test/api/telegram/webhook");
    expect(calls.map((c) => c.method)).toEqual(["setMyCommands", "setMyCommands"]);
    expect(BOT_COMMANDS.length).toBeLessThanOrEqual(100);
  });
});
