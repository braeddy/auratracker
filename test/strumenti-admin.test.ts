import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { AdminAction, AdminGrowth, AdminModeration, AdminUserListRow } from "../src/shared/types";
import { romeDay } from "../src/worker/lib/days";
import { auraOf, circle, createPost, newUser } from "./helpers";

// ADMIN_USERNAMES in vitest.config.ts contiene capo_prova (dalla 2.33.0: strumenti della dashboard admin).
const capoPromise = newUser("capo_prova");
const DAY = 24 * 60 * 60 * 1000;
const days = async (id: string) =>
  (await env.DB.prepare("SELECT day FROM user_days WHERE user_id = ? ORDER BY day").bind(id).all<{ day: string }>()).results.map((r) => r.day);
const actions = async () => (await (await capoPromise).get<{ actions: AdminAction[] }>("/admin/actions")).body.actions;

describe("strumenti della dashboard admin (dalla 2.33.0)", () => {
  it("solo gli admin vedono i nuovi strumenti", async () => {
    const u = await newUser();
    for (const path of ["/admin/growth", "/admin/users/list", "/admin/actions", `/admin/users/${u.username}/moderation`]) {
      expect((await u.get(path)).status).toBe(404);
    }
    expect((await u.post(`/admin/users/${u.username}/suspend`, { value: true })).status).toBe(404);
    expect((await u.post(`/admin/users/${u.username}/delete`, { confirm: u.username })).status).toBe(404);
  });

  it("segna i giorni in cui si apre l'app e li conta tra gli attivi", async () => {
    const capo = await capoPromise;
    const u = await newUser();
    const today = romeDay(Date.now());
    expect(await days(u.id)).toEqual([today]);

    // tre giorni fa ha aperto l'app; oggi la riapre dopo più di 5 minuti
    const old = Date.now() - 3 * DAY;
    await env.DB.batch([
      env.DB.prepare("DELETE FROM user_days WHERE user_id = ?").bind(u.id),
      env.DB.prepare("INSERT INTO user_days (user_id, day) VALUES (?, ?)").bind(u.id, romeDay(old)),
      env.DB.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").bind(old, u.id),
    ]);
    await u.get("/me");
    expect(await days(u.id)).toEqual([romeDay(old), today]);

    const g = (await capo.get<AdminGrowth>("/admin/growth")).body;
    expect(g.days).toHaveLength(30);
    expect(g.days.at(-1)!.day).toBe(today);
    expect(g.today).toBeGreaterThanOrEqual(2);
    expect(g.days.at(-1)!.active).toBe(g.today);
    expect(g.days.find((d) => d.day === romeDay(old))!.active).toBeGreaterThanOrEqual(1);
    expect(g.week).toBeGreaterThanOrEqual(g.today);
    expect(g.month).toBeGreaterThanOrEqual(g.week);
    expect(g.days.at(-1)!.signups).toBeGreaterThanOrEqual(2);
    expect(g.retention).toHaveLength(8);
  });

  it("ritorno dopo l'iscrizione e percorso del nuovo iscritto", async () => {
    const capo = await capoPromise;
    // iscritto 20 giorni fa, tornato 8 giorni dopo: conta per 1 e 7 giorni, non per 30
    const back = await newUser();
    const signup = Date.now() - 20 * DAY;
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET created_at = ? WHERE id = ?").bind(signup, back.id),
      env.DB.prepare("DELETE FROM user_days WHERE user_id = ?").bind(back.id),
      env.DB.prepare("INSERT INTO user_days (user_id, day) VALUES (?, ?), (?, ?)").bind(back.id, romeDay(signup), back.id, romeDay(signup + 8 * DAY)),
    ]);
    const g = (await capo.get<AdminGrowth>("/admin/growth")).body;
    const week = g.retention.find((w) => w.users > 0 && w.week <= romeDay(signup) && romeDay(signup) < addDays(w.week, 7))!;
    expect(week).toBeDefined();
    expect(week.d1).toBeGreaterThanOrEqual(1);
    expect(week.d30).toBeNull(); // troppo presto per dirlo
    // la settimana in corso non ha ancora i 7 giorni
    expect(g.retention.at(-1)!.d7).toBeNull();

    const before = g.funnel.recent;
    const [a, b] = await circle(2);
    await createPost(a!, b!.id, "5");
    const after = (await capo.get<AdminGrowth>("/admin/growth")).body.funnel.recent;
    expect(after.users).toBe(before.users + 2);
    expect(after.friend).toBe(before.friend + 2);
    expect(after.posted).toBe(before.posted + 1);
    expect(after.gaveAura).toBeGreaterThanOrEqual(before.gaveAura + 1);
    expect(g.funnel.all.users).toBeGreaterThanOrEqual(g.funnel.recent.users);
  });

  it("elenco utenti con ordinamenti e filtri", async () => {
    const capo = await capoPromise;
    const [rich, friend] = await circle(2);
    await createPost(friend!, rich!.id, "900");
    const list = async (q: string) => (await capo.get<{ total: number; users: AdminUserListRow[] }>(`/admin/users/list${q}`)).body;

    const byAura = await list("?ordina=aura");
    expect(byAura.users[0]!.id).toBe(rich!.id);
    expect(byAura.users[0]!.aura).toBe(await auraOf(rich!.id));
    expect(byAura.total).toBe(byAura.users.length);

    const seen = (await list("?ordina=accesso")).users.map((u) => u.lastSeenAt ?? 0);
    expect(seen).toEqual([...seen].sort((x, y) => y - x));
    const friends = (await list("?ordina=amici")).users.map((u) => u.friends);
    expect(friends).toEqual([...friends].sort((x, y) => y - x));

    const admins = await list("?filtro=admin");
    expect(admins.users.map((u) => u.username)).toContain("capo_prova");
    expect(admins.users.every((u) => u.admin)).toBe(true);

    await env.DB.prepare("UPDATE users SET verified_at = ? WHERE id = ?").bind(Date.now(), friend!.id).run();
    expect((await list("?filtro=verificati")).users.map((u) => u.id)).toEqual([friend!.id]);
    // un ordinamento sconosciuto ripiega sugli ultimi iscritti
    expect((await capo.get("/admin/users/list?ordina=boh")).status).toBe(200);
  });

  it("sospensione: esce subito, non rientra, e si può riattivare", async () => {
    const capo = await capoPromise;
    const u = await newUser();
    expect((await capo.post(`/admin/users/${u.username}/suspend`, { value: true, reason: "spam ripetuto" })).status).toBe(200);
    expect((await u.get("/me")).status).toBe(401);
    // con la password sbagliata nessun indizio; con quella giusta il motivo del rifiuto
    expect((await u.post("/auth/login", { username: u.username, password: "sbagliata" })).status).toBe(401);
    const login = await u.post<{ error: { message: string } }>("/auth/login", { username: u.username, password: "password-sicura" });
    expect(login.status).toBe(403);
    expect(login.body.error.message).toContain("sospeso");

    const m = (await capo.get<{ moderation: AdminModeration }>(`/admin/users/${u.username}/moderation`)).body.moderation;
    expect(m.suspendedAt).not.toBeNull();
    expect(m.suspendedReason).toBe("spam ripetuto");
    expect(m.actions.map((a) => a.action)).toEqual(["suspend"]);
    expect((await capo.get<{ users: AdminUserListRow[] }>("/admin/users/list?filtro=sospesi")).body.users.map((x) => x.id)).toEqual([u.id]);

    expect((await capo.post(`/admin/users/${u.username}/suspend`, { value: false })).status).toBe(200);
    expect((await u.post("/auth/login", { username: u.username, password: "password-sicura" })).status).toBe(200);
    expect((await u.get("/me")).status).toBe(200);

    // non sé stessi, non un altro admin
    expect((await capo.post("/admin/users/capo_prova/suspend", { value: true })).status).toBe(400);
    const vice = await newUser("vice_prova");
    expect((await capo.post(`/admin/users/${vice.username}/suspend`, { value: true })).status).toBe(400);
    expect((await vice.get("/me")).status).toBe(200);
  });

  it("eliminare un account dalla dashboard chiede di riscrivere lo username", async () => {
    const capo = await capoPromise;
    const [victim, reporter] = await circle(2);
    await reporter!.post("/reports", { kind: "user", targetId: victim!.id, reason: "spam" });
    expect((await capo.post(`/admin/users/${victim!.username}/delete`, { confirm: "qualcun_altro" })).status).toBe(400);
    expect((await capo.post(`/admin/users/${victim!.username}/delete`, { confirm: victim!.username.toUpperCase() })).status).toBe(200);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE id = ?").bind(victim!.id).first("n")).toBe(0);
    expect((await victim!.get("/me")).status).toBe(401);
    // la segnalazione su di lui si chiude
    expect(await env.DB.prepare("SELECT status FROM reports WHERE reporter_id = ?").bind(reporter!.id).first("status")).toBe("removed");
    // il diario tiene il nome anche dopo
    const log = (await actions()).find((a) => a.action === "delete_account")!;
    expect(log.targetName).toContain(victim!.username);
    expect(log.targetUsername).toBeNull();
    expect(log.adminName).toContain("capo_prova");

    expect((await capo.post("/admin/users/capo_prova/delete", { confirm: "capo_prova" })).status).toBe(400);
  });

  it("il diario registra verifiche, admin e segnalazioni decise", async () => {
    const capo = await capoPromise;
    const [a, b] = await circle(2);
    await capo.post(`/admin/users/${a!.username}/verified`, { value: true });
    await capo.post(`/admin/users/${a!.username}/verified`, { value: false });
    await capo.post(`/admin/users/${b!.username}/admin`, { value: true });
    await capo.post(`/admin/users/${b!.username}/admin`, { value: false });
    const post = await createPost(a!, b!.id, "3");
    await a!.post("/reports", { kind: "post", targetId: post.id, reason: "bullismo" });
    const report = await env.DB.prepare("SELECT id FROM reports WHERE target_id = ?").bind(post.id).first<{ id: string }>();
    expect((await capo.post(`/admin/reports/${report!.id}`, { action: "dismiss" })).status).toBe(200);

    const log = await actions();
    expect(log.slice(0, 5).map((x) => x.action)).toEqual(["report_dismiss", "admin_remove", "admin_add", "unverify", "verify"]);
    expect(log[0]!.targetUsername).toBe(a!.username);
    expect(log[0]!.detail).toContain("Post");
    const m = (await capo.get<{ moderation: AdminModeration }>(`/admin/users/${a!.username}/moderation`)).body.moderation;
    expect(m.reportsMade).toHaveLength(1);
    expect(m.reportsMade[0]!.status).toBe("dismissed");
  });

  it("la moderazione mostra blocchi e segnalazioni ricevute", async () => {
    const capo = await capoPromise;
    const [a, b] = await circle(2);
    await a!.post(`/users/${b!.id}/block`);
    await a!.post("/reports", { kind: "user", targetId: b!.id, reason: "spam" });
    const mb = (await capo.get<{ moderation: AdminModeration }>(`/admin/users/${b!.username}/moderation`)).body.moderation;
    expect(mb.blockedBy.map((x) => x.username)).toEqual([a!.username]);
    expect(mb.reportsReceived).toHaveLength(1);
    expect(mb.reportsReceived[0]!.other?.username).toBe(a!.username);
    const ma = (await capo.get<{ moderation: AdminModeration }>(`/admin/users/${a!.username}/moderation`)).body.moderation;
    expect(ma.blocked.map((x) => x.username)).toEqual([b!.username]);
  });
});

function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
