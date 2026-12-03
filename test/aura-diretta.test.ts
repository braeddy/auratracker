import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { Post, VoteEntry } from "../src/shared/types";
import worker from "../src/worker/index";
import { auraOf, befriend, circle, createPost, newUser, type User } from "./helpers";

const T = 1_000n; // massimo per una singola aggiunta

const give = (u: User, postId: string, value: string) => u.put<{ post: Post }>(`/posts/${postId}/aura`, { value });

async function runCron() {
  const ctx = createExecutionContext();
  await worker.scheduled(createScheduledController({ cron: "*/5 * * * *", scheduledTime: Date.now() }), env, ctx);
  await waitOnExecutionContext(ctx);
}

const events = async (userId: string) =>
  (await env.DB.prepare("SELECT delta, total_after FROM aura_events WHERE user_id = ? ORDER BY rowid").bind(userId).all<{ delta: string; total_after: string }>())
    .results;

describe("aura data direttamente dagli amici", () => {
  it("l'aura dell'autore si somma subito; ogni amico aggiunge, cambia o toglie la sua", async () => {
    const [a, b, c, d] = await circle(4);
    const post = await createPost(a!, d!.id, "100");
    expect([post.status, post.auraTotal, post.giversCount, post.myAura]).toEqual(["open", "100", 1, "100"]);
    expect(await auraOf(d!.id)).toBe("100");

    expect((await give(b!, post.id, "50")).body.post.auraTotal).toBe("150");
    expect(await auraOf(d!.id)).toBe("150");
    await give(b!, post.id, "-20"); // cambia: −70 rispetto a prima
    expect(await auraOf(d!.id)).toBe("80");
    await give(c!, post.id, "1000");
    expect(await auraOf(d!.id)).toBe("1080");
    const removed = (await c!.delete<{ post: Post }>(`/posts/${post.id}/aura`)).body.post;
    expect([removed.auraTotal, removed.giversCount, removed.myAura]).toEqual(["80", 2, null]);
    expect(await auraOf(d!.id)).toBe("80");
    await give(a!, post.id, "0"); // anche "0" la toglie
    expect(await auraOf(d!.id)).toBe("-20");

    // Tutto visibile: chi ha dato quanto
    const list = (await d!.get<{ votes: VoteEntry[] }>(`/posts/${post.id}/aura`)).body.votes;
    expect(list.map((v) => [v.user.id, v.value])).toEqual([[b!.id, "-20"]]);
    // Storico: un movimento per ogni modifica, con i totali giusti
    expect((await events(d!.id)).map((e) => [e.delta, e.total_after])).toEqual([
      ["100", "100"],
      ["50", "150"],
      ["-70", "80"],
      ["1000", "1080"],
      ["-1000", "80"],
      ["-100", "-20"],
    ]);
  });

  it("possono dare aura solo gli amici (di adesso) della persona, mai la persona stessa", async () => {
    const [a, b, d] = await circle(3);
    const e = await newUser(); // amica solo di a, l'autore: dalla 2.1.0 il post non lo vede nemmeno
    await befriend(a!, e);
    const post = await createPost(a!, d!.id, "10");
    expect((await e.get(`/posts/${post.id}`)).status).toBe(404);
    expect((await give(e, post.id, "1")).status).toBe(404);
    expect((await give(d!, post.id, "1")).status).toBe(403);
    expect((await d!.get<{ post: Post }>(`/posts/${post.id}`)).body.post.canGive).toBe(false);
    expect((await give(await newUser(), post.id, "1")).status).toBe(404);
    expect((await b!.get<{ post: Post }>(`/posts/${post.id}`)).body.post.canGive).toBe(true);
    // chi diventa amico dopo può dare aura anche lui
    await befriend(e, d!);
    expect((await give(e, post.id, "5")).status).toBe(200);
    expect(await auraOf(d!.id)).toBe("15");
  });

  it("post su di sé: niente aura dell'autore, decidono gli amici; nessun numero minimo di amici", async () => {
    const [a, b] = await circle(2);
    const r = await a!.post<{ post: Post }>("/posts", { targetUserId: a!.id, body: "Ho corso la maratona" });
    expect(r.status).toBe(201);
    expect([r.body.post.auraTotal, r.body.post.giversCount, r.body.post.canGive]).toEqual(["0", 0, false]);
    await give(b!, r.body.post.id, "42");
    expect(await auraOf(a!.id)).toBe("42");
    // su un amico serve scegliere l'aura
    expect((await a!.post("/posts", { targetUserId: b!.id, body: "x" })).status).toBe(400);
    expect((await a!.post("/posts", { targetUserId: b!.id, body: "x", proposedValue: "0" })).status).toBe(400);
    // e solo sui propri amici
    expect((await a!.post("/posts", { targetUserId: (await newUser()).id, body: "x", proposedValue: "1" })).status).toBe(403);
  });

  it("aggiunte in parallelo da tanti amici: nessun aggiornamento perso", async () => {
    const users = await circle(9);
    const [a, d] = [users[0]!, users[1]!];
    const post = await createPost(a, d.id, String(T));
    const others = users.slice(2);
    await Promise.all(others.map((u, i) => give(u, post.id, String(BigInt(i + 1) * (T / 7n)))));
    await Promise.all(others.slice(0, 3).map((u) => give(u, post.id, "-1"))); // cambi in parallelo
    let expected = T;
    others.forEach((_, i) => (expected += i < 3 ? -1n : BigInt(i + 1) * (T / 7n)));
    expect(await auraOf(d.id)).toBe(expected.toString());
    const ev = await events(d.id);
    expect(ev.at(-1)!.total_after).toBe(expected.toString());
    expect(ev.reduce((s, e) => s + BigInt(e.delta), 0n)).toBe(expected);
  });

  it("numeri enormi: oltre 2^53 resta esatto", async () => {
    const [a, b, d] = await circle(3);
    const start = 2n ** 62n + 1n;
    await env.DB.prepare("UPDATE users SET aura = ?, aura_sort = ? WHERE id = ?").bind(start.toString(), Number(start), d!.id).run();
    const p = await createPost(a!, d!.id, String(T));
    await give(b!, p.id, String(-T + 1n));
    expect(await auraOf(d!.id)).toBe((start + 1n).toString());
    expect((await d!.get<{ aura: string }>("/me/summary")).body.aura).toBe((start + 1n).toString());
  });

  it("regole lato server sui valori", async () => {
    const [a, b, c] = await circle(3);
    const post = await createPost(a!, c!.id, "10");
    for (const bad of ["1001", "-1001", "10000", "1000000000000", "1.5", "1e3", 5, "  7"]) {
      expect((await b!.put(`/posts/${post.id}/aura`, { value: bad })).status).toBe(400);
    }
    expect((await a!.post("/posts", { targetUserId: c!.id, body: "x", proposedValue: "-1001" })).status).toBe(400);
  });

  it("il cron somma una sola volta le aggiunte rimaste indietro (voti dei post vecchi)", async () => {
    const [a, b, c, d] = await circle(4);
    const post = await createPost(a!, d!.id, "10");
    // come dopo la migrazione 0009: voti presenti ma non ancora sommati
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO feed_votes (post_id, user_id, value, created_at, updated_at) VALUES (?, ?, '20', ?, ?)").bind(post.id, b!.id, now, now),
      env.DB.prepare("INSERT INTO feed_votes (post_id, user_id, value, created_at, updated_at) VALUES (?, ?, '-5', ?, ?)").bind(post.id, c!.id, now, now),
    ]);
    expect(await auraOf(d!.id)).toBe("10");
    await Promise.all([runCron(), runCron(), runCron()]);
    await runCron();
    expect(await auraOf(d!.id)).toBe("25");
    expect(await events(d!.id)).toHaveLength(3);
  });

  it("votazioni che ti aspettano: post recenti sui tuoi amici dove non hai ancora dato aura", async () => {
    const [a, b, , d] = await circle(4);
    await createPost(a!, d!.id, "1");
    const onB = await createPost(a!, b!.id, "1");
    expect((await b!.get<{ pendingVotes: number }>("/me/summary")).body.pendingVotes).toBe(1); // l'altro è su di lui
    expect((await d!.get<{ pendingVotes: number }>("/me/summary")).body.pendingVotes).toBe(1);
    expect((await a!.get<{ pendingVotes: number }>("/me/summary")).body.pendingVotes).toBe(0);
    await give(d!, onB.id, "3");
    expect((await d!.get<{ pendingVotes: number }>("/me/summary")).body.pendingVotes).toBe(0);
  });
});

describe("feed degli amici", () => {
  it("vedo i post su un mio amico (o su di me, o scritti da me); non quelli scritti da un amico su chi non conosco", async () => {
    const [a, b, c] = await circle(3);
    const x = await newUser(); // amico di a soltanto: dalla 2.1.0 non vede i post di a su b
    await befriend(a!, x);
    const stranger = await newUser();
    const onB = await createPost(a!, b!.id, "1", { body: "su b" });

    expect((await x.get<{ items: Post[] }>("/feed")).body.items).toEqual([]);
    expect((await x.get(`/posts/${onB.id}`)).status).toBe(404);
    expect((await a!.get<{ items: Post[] }>("/feed")).body.items.map((p) => p.id)).toEqual([onB.id]);
    expect((await c!.get<{ items: Post[] }>("/feed")).body.items.map((p) => p.id)).toEqual([onB.id]);
    expect((await b!.get<{ items: Post[] }>("/feed")).body.items.map((p) => p.id)).toEqual([onB.id]);
    expect((await stranger.get<{ items: Post[] }>("/feed")).body.items).toEqual([]);
    expect((await stranger.get(`/posts/${onB.id}`)).status).toBe(404);
    expect((await c!.get<{ items: Post[] }>(`/feed?user=${a!.id}`)).body.items).toEqual([]);
    expect((await c!.get<{ items: Post[] }>(`/feed?user=${b!.id}`)).body.items).toHaveLength(1);
  });

  it("paginazione a cursore, in ordine cronologico inverso", async () => {
    const [a, , c] = await circle(3);
    const ids: string[] = [];
    for (let i = 0; i < 25; i++) ids.push((await createPost(a!, c!.id, String(i + 1))).id);
    const p1 = await a!.get<{ items: Post[]; nextCursor: string }>("/feed");
    expect(p1.body.items).toHaveLength(20);
    const p2 = await a!.get<{ items: Post[]; nextCursor: string | null }>(`/feed?cursor=${p1.body.nextCursor}`);
    expect(p2.body.items).toHaveLength(5);
    expect(p2.body.nextCursor).toBeNull();
    const all = [...p1.body.items, ...p2.body.items].map((p) => p.id);
    expect(new Set(all).size).toBe(25);
    expect(all[0]).toBe(ids.at(-1));
  });
});
