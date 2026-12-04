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
    expect(buttons(card)).toEqual([`k:take:${id}`, `k:done:${id}`, `k:prio:${id}`, `k:lab:${id}`]);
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
    expect(buttons(done)).toEqual([`k:reopen:${id}`, `k:prio:${id}`, `k:lab:${id}`]);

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
    expect(buttons(await say(`/a${a.id}`))).toEqual([`k:take:${a.id}`, `k:done:${a.id}`, `k:prio:${a.id}`, `k:lab:${a.id}`]);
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

describe("priorità ed etichette della bacheca", () => {
  const prioOf = async (id: number) => (await env.DB.prepare("SELECT priority FROM kanban_tasks WHERE id = ?").bind(id).first<{ priority: number }>())!.priority;
  const labelsOfTask = async (id: number) =>
    (
      await env.DB.prepare(
        "SELECT l.name FROM kanban_task_labels tl JOIN kanban_labels l ON l.id = tl.label_id WHERE tl.task_id = ? AND l.deleted_at IS NULL ORDER BY l.name",
      )
        .bind(id)
        .all<{ name: string }>()
    ).results.map((r) => r.name);

  it("le attività nuove sono «normale»; /nuovo legge #etichette e !priorità dal testo", async () => {
    const plain = await newTask("Rifare le icone");
    expect(await prioOf(plain.id)).toBe(2);
    expect(plain.card.text).toContain("Priorità: ⚪ Normale");

    const { id, card } = await newTask("Login rotto #bug !urgente #Design #inventata");
    const row = await env.DB.prepare("SELECT title FROM kanban_tasks WHERE id = ?").bind(id).first<{ title: string }>();
    expect(row!.title).toBe("Login rotto");
    expect(await prioOf(id)).toBe(0);
    expect(await labelsOfTask(id)).toEqual(["bug", "design"]);
    expect(card.text).toContain("Priorità: 🔴 Urgente");
    expect(card.text).toContain("Etichette: 🐛 bug, 🎨 design");
    expect(card.text).toContain("#inventata");
    expect(card.text).toContain("non messe");
  });

  it("/priorita cambia la priorità; senza livello mostra i pulsanti", async () => {
    const { id } = await newTask("Notifiche doppie");
    expect((await say(`/priorita ${id} alta`)).text).toContain("🟠 Alta");
    expect(await prioOf(id)).toBe(1);
    expect((await say(`/priorità ${id} !bassa`)).text).toContain("🔵 Bassa");
    expect((await say(`/priorita ${id} boh`)).text).toContain("urgente, alta, normale, bassa");
    const menu = await say(`/priorita ${id}`);
    expect(buttons(menu)).toEqual([`k:p0:${id}`, `k:p1:${id}`, `k:p2:${id}`, `k:p3:${id}`, `k:back:${id}`]);
    expect(menu.reply_markup!.inline_keyboard.flat()[3]!.text).toBe("✓ 🔵 Bassa");
  });

  /** Il tocco su un pulsante: la scheda che il webhook manderebbe con editMessageText. */
  async function tap(data: string): Promise<Body & { toast: string }> {
    const action = await handleBotUpdate(env as TelegramEnv, {
      callback_query: { id: "cb", from: ANNA, data, message: { message_id: 5, chat: { id: ADMIN } } },
    });
    if (action?.kind !== "button" || !action.edit) throw new Error(`nessuna scheda per ${data}`);
    return { toast: action.toast, text: action.edit.reply.text, reply_markup: { inline_keyboard: action.edit.reply.keyboard ?? [] } };
  }

  it("i pulsanti aprono i menu, cambiano priorità ed etichette e tornano alla scheda", async () => {
    const { id } = await newTask("Pagina lenta");
    const prioMenu = await tap(`k:prio:${id}`);
    expect(prioMenu.text).toContain("Scegli la priorità");
    expect(buttons(prioMenu)).toContain(`k:p0:${id}`);
    const set = await tap(`k:p1:${id}`);
    expect(set.toast).toBe("Priorità: 🟠 Alta");
    expect(await prioOf(id)).toBe(1);
    expect(buttons(set)).toContain(`k:prio:${id}`);

    const labMenu = await tap(`k:lab:${id}`);
    const bug = buttons(labMenu).find((d) => labMenu.reply_markup!.inline_keyboard.flat().find((b) => b.callback_data === d)!.text.includes("bug"))!;
    expect(bug).toMatch(new RegExp(`^k:l\\d+:${id}$`));
    const on = await tap(bug);
    expect(await labelsOfTask(id)).toEqual(["bug"]);
    expect(on.reply_markup!.inline_keyboard.flat().find((b) => b.callback_data === bug)!.text).toBe("✓ 🐛 bug");
    await tap(bug);
    expect(await labelsOfTask(id)).toEqual([]);
    const back = await tap(`k:back:${id}`);
    expect(buttons(back)).toContain(`k:take:${id}`);
  });

  it("/etichetta mette e toglie; /etichette crea ed elimina le etichette personalizzate", async () => {
    const { id } = await newTask("App per Android");
    expect((await say(`/etichette nuova Android 🤖`)).text).toContain("Creata 🤖 <b>android</b>");
    expect((await say(`/etichette nuova android`)).text).toContain("c'è già");
    expect((await say(`/etichette nuova alta`)).text).toContain("è già una priorità");
    expect((await say(`/etichette nuova x<y`)).text).toContain("una parola sola");
    expect((await say(`/etichette nuova mobile ciao`)).text).toContain("solo un'emoji");

    const added = await say(`/etichetta ${id} android #idea`);
    expect(await labelsOfTask(id)).toEqual(["android", "idea"]);
    expect(added.text).toContain("➕ 🤖 android");
    await say(`/etichetta ${id} idea`);
    expect(await labelsOfTask(id)).toEqual(["android"]);
    expect((await say(`/etichetta ${id} nonesiste`)).text).toContain("non esiste");

    const list = (await say("/etichette")).text!;
    expect(list).toContain("🤖 android · 1 aperta");
    expect(list).toContain("🐛 bug");

    expect((await say("/etichette elimina android")).text).toContain("Eliminata");
    expect(await labelsOfTask(id)).toEqual([]);
    expect((await say("/etichette")).text).not.toContain("android");
    // Si può ricreare con lo stesso nome.
    expect((await say(`/etichette nuova android`)).text).toContain("Creata");
  });

  it("/bacheca ordina per priorità e filtra per etichetta o priorità", async () => {
    const low = await newTask("Zzz piano piano !bassa");
    const urgent = await newTask("Zzz subito #bug !urgente");
    const normal = await newTask("Zzz normale #design");
    const board = (await say("/bacheca")).text!;
    expect(board.indexOf(`/a${urgent.id} 🔴 Zzz subito #bug`)).toBeGreaterThan(-1);
    expect(board.indexOf(`/a${urgent.id}`)).toBeLessThan(board.indexOf(`/a${normal.id}`));
    expect(board.indexOf(`/a${normal.id} Zzz normale #design`)).toBeLessThan(board.indexOf(`/a${low.id} 🔵`));

    const onlyBug = (await say("/bacheca #bug")).text!;
    expect(onlyBug).toContain("solo 🐛 bug");
    expect(onlyBug).toContain(`/a${urgent.id}`);
    expect(onlyBug).not.toContain(`/a${normal.id}`);
    const onlyUrgent = (await say("/bacheca urgente")).text!;
    expect(onlyUrgent).toContain(`/a${urgent.id}`);
    expect(onlyUrgent).not.toContain(`/a${low.id}`);
    expect((await say("/bacheca #boh")).text).toContain("Non conosco");
  });

  it("il riepilogo del mattino conta le urgenti", async () => {
    await newTask("Server giù !urgente");
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (String(input).endsWith("/sendMessage")) sent.push(JSON.parse(String(init?.body)).text);
      return new Response(JSON.stringify({ ok: true, result: true }));
    });
    await sendDailySummary({ ...env, TELEGRAM_BOT_TOKEN: "123:abc" } as TelegramEnv);
    expect(sent.join("\n")).toMatch(/\d+ urgent[ei] 🔴/);
  });
});
