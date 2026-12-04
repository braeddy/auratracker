import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { AdminBoard, AdminCommunity, AdminLabel, AdminOverview, AdminTask, AdminUserInfo, AdminUsers } from "../src/shared/types";
import { teamLinks } from "../src/worker/services/team";
import { handleUpdate, type TelegramEnv } from "../src/worker/services/telegram";
import { circle, Client, createPost, newUser } from "./helpers";

// ADMIN_USERNAMES in vitest.config.ts: "capo_prova=@Capo_TG, @Vice_Prova, terzo_prova = terzo_tg"
const capo = () => newUser("capo_prova");

describe("dashboard admin: accesso", () => {
  it("per chi non è admin ogni indirizzo è «non trovato», come se non esistesse", async () => {
    const someone = await newUser();
    for (const path of ["/admin/access", "/admin/overview", "/admin/users", "/admin/board", "/admin/community", "/admin/inventato"]) {
      const res = await someone.get<{ error: { code: string; message: string } }>(path);
      expect(res.status).toBe(404);
      expect(res.body.error).toEqual({ code: "NOT_FOUND", message: "Endpoint non trovato." });
    }
    expect((await someone.post("/admin/board/tasks", { title: "x" })).status).toBe(404);
  });

  it("senza sessione serve l'accesso (401), come il resto dell'API", async () => {
    expect((await new Client().get("/admin/access")).status).toBe(401);
  });

  it("gli admin entrano; maiuscole e @ nell'elenco non contano", async () => {
    const a = await getAdmin();
    expect((await a.get("/admin/access")).body).toEqual({ admin: true });
    const b = await newUser("VICE_prova");
    expect((await b.get("/admin/access")).status).toBe(200);
  });
});

describe("dashboard admin: dati", () => {
  it("panoramica con statistiche, settimana, salute ed errori", async () => {
    const admin = await getAdmin();
    const [x, y] = await circle(2);
    await createPost(x!, y!.id, "10");
    await env.DB.prepare("INSERT INTO monitor_errors (at, source, message) VALUES (?, 'GET /api/x', 'Error: prova')").bind(Date.now()).run();
    const res = await admin.get<AdminOverview>("/admin/overview");
    expect(res.status).toBe(200);
    expect(res.body.stats.users).toBeGreaterThanOrEqual(3);
    expect(res.body.stats.posts24h).toBeGreaterThanOrEqual(1);
    expect(res.body.week).toHaveLength(7);
    expect(res.body.week.reduce((s, d) => s + d.posts, 0)).toBeGreaterThanOrEqual(1);
    expect(res.body.health.errors24h).toBeGreaterThanOrEqual(1);
    expect(res.body.health.problems.some((p) => p.includes("errori"))).toBe(true);
    expect(res.body.errors[0]!.message).toBe("Error: prova");
  });

  it("utenti: ultimi iscritti, attivi, senza amici, ricerca e scheda", async () => {
    const admin = await getAdmin();
    const [x, y] = await circle(2);
    await createPost(x!, y!.id, "10");
    const solo = await newUser();
    const users = (await admin.get<AdminUsers>("/admin/users")).body;
    expect(users.recent[0]!.username).toBe(solo.username);
    expect(users.active.some((u) => u.username === x!.username)).toBe(true);
    expect(users.lonely.users.some((u) => u.username === solo.username)).toBe(true);

    const found = await admin.get<{ users: Array<{ username: string }>; tooShort: boolean }>(`/admin/users/search?q=${solo.username.slice(0, 8)}`);
    expect(found.body.users.map((u) => u.username)).toContain(solo.username);
    expect((await admin.get<{ tooShort: boolean }>("/admin/users/search?q=a")).body.tooShort).toBe(true);

    const card = await admin.get<{ user: AdminUserInfo }>(`/admin/users/${y!.username}`);
    expect(card.body.user).toMatchObject({ username: y!.username, aura: "10", friends: 1, postsAbout: 1 });
    expect((await admin.get("/admin/users/nessuno_cosi")).status).toBe(404);
  });

  it("classifica e ultimi post", async () => {
    const admin = await getAdmin();
    const [x, y] = await circle(2);
    await createPost(x!, y!.id, "500", { body: "ha vinto la partita" });
    const c = (await admin.get<AdminCommunity>("/admin/community")).body;
    expect(c.top[0]!.rank).toBe(1);
    expect(c.top.some((u) => u.username === y!.username && u.aura === "500")).toBe(true);
    expect(c.posts.some((p) => p.body === "ha vinto la partita" && p.author === x!.username && p.target === y!.username)).toBe(true);
  });
});

/** L'admin dei test: registrato una volta sola e riusato da tutti i test del file. */
let admin: Promise<Client> | null = null;
function getAdmin() {
  admin ??= capo();
  return admin;
}

describe("dashboard admin: bacheca", () => {
  it("crea, sposta, cambia priorità ed etichette; il bot vede le stesse attività", async () => {
    const admin = await getAdmin();
    const board0 = (await admin.get<AdminBoard>("/admin/board")).body;
    const bug = board0.labels.find((l) => l.name === "bug")!;
    expect(bug).toBeDefined();

    const created = await admin.post<{ task: AdminTask }>("/admin/board/tasks", { title: "  Pagina   admin  ", priority: 1, labelIds: [bug.id, 99999] });
    expect(created.status).toBe(201);
    const t = created.body.task;
    expect(t).toMatchObject({ title: "Pagina admin", status: "todo", priority: 1, assigneeName: null });
    expect(t.labels.map((l) => l.name)).toEqual(["bug"]);

    const taken = await admin.patch<{ task: AdminTask }>(`/admin/board/tasks/${t.id}`, { status: "doing" });
    expect(taken.body.task).toMatchObject({ status: "doing", assigneeName: "capo_prova" });

    const changed = await admin.patch<{ task: AdminTask }>(`/admin/board/tasks/${t.id}`, { priority: 0, labelIds: [], title: "Pagina admin fatta bene" });
    expect(changed.body.task).toMatchObject({ priority: 0, title: "Pagina admin fatta bene", labels: [] });

    const done = await admin.patch<{ task: AdminTask }>(`/admin/board/tasks/${t.id}`, { status: "done" });
    expect(done.body.task.status).toBe("done");
    expect(done.body.task.doneAt).not.toBeNull();

    // Il bot legge la stessa tabella.
    const tg = { ...env, TELEGRAM_CHAT_IDS: "4242" } as TelegramEnv;
    const text = await handleUpdate(tg, { message: { chat: { id: 4242 }, text: `/a${t.id}` } });
    expect(text).toContain("Pagina admin fatta bene");
    expect(text).toContain("🔴 Urgente");

    expect((await admin.patch(`/admin/board/tasks/${t.id}`, {})).status).toBe(400);
    expect((await admin.post("/admin/board/tasks", { title: "   " })).status).toBe(400);

    expect((await admin.delete(`/admin/board/tasks/${t.id}`)).status).toBe(200);
    expect((await admin.get<AdminBoard>("/admin/board")).body.tasks.some((x) => x.id === t.id)).toBe(false);
    expect((await admin.patch(`/admin/board/tasks/${t.id}`, { status: "todo" })).status).toBe(404);
  });

  it("le etichette personalizzate si creano ed eliminano con gli stessi controlli del bot", async () => {
    const admin = await getAdmin();
    const res = await admin.post<{ label: AdminLabel }>("/admin/board/labels", { name: "#Android", emoji: "🤖" });
    expect(res.status).toBe(201);
    expect(res.body.label).toMatchObject({ name: "android", emoji: "🤖" });
    expect((await admin.post("/admin/board/labels", { name: "android" })).status).toBe(409);
    expect((await admin.post("/admin/board/labels", { name: "due parole" })).status).toBe(400);
    expect((await admin.post("/admin/board/labels", { name: "urgente" })).status).toBe(400);
    expect((await admin.post("/admin/board/labels", { name: "mobile", emoji: "ciao" })).status).toBe(400);

    const board = (await admin.get<AdminBoard>("/admin/board")).body;
    expect(board.labels.find((l) => l.name === "android")).toMatchObject({ open: 0 });
    expect((await admin.delete(`/admin/board/labels/${res.body.label.id}`)).status).toBe(200);
    expect((await admin.get<AdminBoard>("/admin/board")).body.labels.some((l) => l.name === "android")).toBe(false);
  });
});

describe("team: account dell'app collegati a Telegram", () => {
  const tg = { ...env, TELEGRAM_CHAT_IDS: "4242" } as TelegramEnv;
  const say = (text: string, from: { id: number; first_name: string; username?: string }) =>
    handleUpdate(tg, { message: { chat: { id: 4242 }, from, text } });

  it("legge l'elenco: username, = e Telegram; spazi e @ non contano, Telegram resta scritto com'è", () => {
    expect(teamLinks({ ADMIN_USERNAMES: " Brae=@Braeddyy, simo = Simo7772 ,Pompiere, brae=altro, " } as unknown as Env)).toEqual([
      { username: "brae", telegram: "Braeddyy" },
      { username: "simo", telegram: "Simo7772" },
      { username: "pompiere", telegram: null },
    ]);
    expect(teamLinks({} as Env)).toEqual([]);
  });

  it("chi scrive dal suo Telegram collegato è la stessa persona dell'app; gli altri restano col nome di Telegram", async () => {
    const admin = await getAdmin();
    const { task } = (await admin.post<{ task: AdminTask }>("/admin/board/tasks", { title: "Collegare Telegram" })).body;

    // @capo_tg è collegato a capo_prova: «Prendo» da Telegram la dà alla persona dell'app.
    await say(`/prendo ${task.id}`, { id: 1, first_name: "Nome Telegram", username: "CAPO_TG" });
    let t = (await admin.get<AdminBoard>("/admin/board")).body.tasks.find((x) => x.id === task.id)!;
    expect(t).toMatchObject({ status: "doing", assigneeName: "capo_prova", assigneeUsername: "capo_prova" });

    // Uno qualsiasi del gruppo, senza collegamento: il nome di Telegram, nessuno username.
    await say(`/prendo ${task.id}`, { id: 2, first_name: "Ospite", username: "ospite_tg" });
    t = (await admin.get<AdminBoard>("/admin/board")).body.tasks.find((x) => x.id === task.id)!;
    expect(t).toMatchObject({ assigneeName: "Ospite", assigneeUsername: null });

    // /assegna riconosce la persona del team anche dal suo @ di Telegram.
    await say(`/assegna ${task.id} @Capo_TG`, { id: 2, first_name: "Ospite" });
    t = (await admin.get<AdminBoard>("/admin/board")).body.tasks.find((x) => x.id === task.id)!;
    expect(t).toMatchObject({ assigneeName: "capo_prova", assigneeUsername: "capo_prova" });

    // Dall'app: stessa persona, stesso username.
    await say(`/lascio ${task.id}`, { id: 2, first_name: "Ospite" });
    t = (await admin.patch<{ task: AdminTask }>(`/admin/board/tasks/${task.id}`, { status: "doing" })).body.task;
    expect(t).toMatchObject({ assigneeName: "capo_prova", assigneeUsername: "capo_prova" });
  });

  it("collegato a uno username non ancora iscritto: da Telegram resta il nome di Telegram", async () => {
    const admin = await getAdmin();
    const { task } = (await admin.post<{ task: AdminTask }>("/admin/board/tasks", { title: "Prova terzo" })).body;
    await say(`/prendo ${task.id}`, { id: 3, first_name: "Terzo", username: "terzo_tg" });
    const board = (await admin.get<AdminBoard>("/admin/board")).body;
    expect(board.tasks.find((x) => x.id === task.id)).toMatchObject({ assigneeName: "Terzo", assigneeUsername: null });
    expect(board.team).toEqual([
      { username: "capo_prova", displayName: "capo_prova", telegram: "Capo_TG" },
      // Registrato (in un test sopra) come VICE_prova: lo username si mostra com'è scritto nell'app.
      { username: "VICE_prova", displayName: "VICE_prova", telegram: null },
      { username: "terzo_prova", displayName: null, telegram: "terzo_tg" },
    ]);
  });
});
