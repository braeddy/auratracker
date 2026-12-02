import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { Post, VoteEntry } from "../src/shared/types";
import worker from "../src/worker/index";
import { closePostIfDue } from "../src/worker/services/voting";
import { auraOf, befriend, circle, createPost, newUser, type User } from "./helpers";

const T = 1_000_000_000_000n;

const vote = (u: User, postId: string, value: string) => u.put<{ post: Post }>(`/posts/${postId}/vote`, { value });

async function expire(postId: string) {
  await env.DB.prepare("UPDATE feed_posts SET closes_at = ? WHERE id = ?").bind(Date.now() - 1, postId).run();
}

async function runCron() {
  const ctx = createExecutionContext();
  await worker.scheduled(createScheduledController({ cron: "*/5 * * * *", scheduledTime: Date.now() }), env, ctx);
  await waitOnExecutionContext(ctx);
}

describe("chi può votare", () => {
  it("solo gli amici della persona interessata; aventi diritto salvati alla creazione", async () => {
    // d è amica di a, b, c; e è amica solo di a (non di d)
    const [a, b, c, d] = await circle(4);
    const e = await newUser();
    await befriend(a!, e);
    const post = await createPost(a!, d!.id, "10");
    expect(post.eligibleCount).toBe(3); // a, b, c (d esclusa)
    expect(post.votersCount).toBe(1); // la proposta di a è il suo voto

    // e vede il post (è amica dell'autore) ma non può votare: non è amica di d
    const asE = (await e.get<{ post: Post }>(`/posts/${post.id}`)).body.post;
    expect([asE.isVoter, asE.canVote]).toEqual([false, false]);
    expect((await vote(e, post.id, "1")).status).toBe(403);

    // chi diventa amico di d DOPO la pubblicazione non vota e non cambia il conteggio
    const late = await newUser();
    await befriend(late, d!);
    expect((await vote(late, post.id, "1")).status).toBe(403);
    expect((await a!.get<{ post: Post }>(`/posts/${post.id}`)).body.post.eligibleCount).toBe(3);

    // la persona interessata non vota su sé stessa
    expect((await vote(d!, post.id, "1")).status).toBe(403);
    await vote(b!, post.id, "20");
    const closed = (await vote(c!, post.id, "30")).body.post;
    expect(closed.status).toBe("closed"); // hanno votato tutti e 3
  });

  it("si possono pubblicare post solo sui propri amici (o su di sé), con almeno 2 aventi diritto", async () => {
    const [a, b] = await circle(2);
    const stranger = await newUser();
    expect((await a!.post("/posts", { targetUserId: stranger.id, body: "x", proposedValue: "1" })).status).toBe(403);
    // b ha un solo amico (a): non basta
    const r = await a!.post<{ error: { message: string } }>("/posts", { targetUserId: b!.id, body: "x", proposedValue: "1" });
    expect(r.status).toBe(409);
    expect(r.body.error.message).toMatch(/meno di 2/);
  });

  it("post su sé stessi: votano i miei amici, la mia proposta non conta come voto", async () => {
    const [a, b, c] = await circle(3);
    const post = await createPost(a!, a!.id, String(T));
    expect([post.votersCount, post.eligibleCount, post.canVote]).toEqual([0, 2, false]);
    await vote(b!, post.id, "10");
    const closed = (await vote(c!, post.id, "20")).body.post;
    expect(closed.status).toBe("closed");
    expect(closed.result!.avg).toBe("15");
    expect(await auraOf(a!.id)).toBe("15");
  });
});

describe("votazioni", () => {
  it("segretezza: durante la votazione si vede solo quanti hanno votato, mai i valori né la media", async () => {
    const [a, b, c, d] = await circle(4);
    const post = await createPost(a!, d!.id, "123456789");
    expect(post.proposedValue).toBe("123456789"); // l'autore vede il proprio
    const vb = await vote(b!, post.id, "987654321");
    expect([vb.body.post.votersCount, vb.body.post.myVote, vb.body.post.result]).toEqual([2, "987654321", null]);

    const asC = await c!.get(`/posts/${post.id}`);
    const feedC = await c!.get("/feed");
    for (const raw of [JSON.stringify(asC.body), JSON.stringify(feedC.body)]) {
      expect(raw).not.toContain("123456789");
      expect(raw).not.toContain("987654321");
    }
    expect((await c!.get(`/posts/${post.id}/votes`)).status).toBe(403);
    expect((await d!.get<{ post: Post }>(`/posts/${post.id}`)).body.post.canVote).toBe(false);
  });

  it("si chiude appena votano tutti; media arrotondata sommata all'aura totale; dopo si vedono i voti", async () => {
    const [a, b, c, d] = await circle(4);
    const post = await createPost(a!, d!.id, "100");
    await vote(b!, post.id, "201");
    await vote(b!, post.id, "300"); // modifica del voto finché è aperta
    const last = await vote(c!, post.id, "-1");
    expect(last.body.post.status).toBe("closed");
    expect(last.body.post.result).toEqual({ avg: "133", voters: 3, min: "-1", max: "300" }); // (100+300−1)/3
    expect(await auraOf(d!.id)).toBe("133");
    const votes = await d!.get<{ votes: VoteEntry[] }>(`/posts/${post.id}/votes`);
    expect(votes.body.votes.map((v) => v.value).sort()).toEqual(["-1", "100", "300"]);
    expect((await vote(b!, post.id, "1")).status).toBe(409);
  });

  it("quorum: con meno di 2 voti alla scadenza il post è non valido e non assegna aura (cron)", async () => {
    const [a, , c] = await circle(3);
    const post = await createPost(a!, c!.id, "1000000");
    await expire(post.id);
    await runCron();
    const after = (await a!.get<{ post: Post }>(`/posts/${post.id}`)).body.post;
    expect([after.status, after.result, after.votersCount]).toEqual(["invalid", null, 1]);
    expect(await auraOf(c!.id)).toBe("0");
    expect((await a!.get(`/posts/${post.id}/votes`)).status).toBe(403); // non valido: voti mai visibili
  });

  it("chiusura pigra: aprendo il feed i post scaduti vengono chiusi", async () => {
    const [a, b, , d] = await circle(4);
    const post = await createPost(a!, d!.id, "-10");
    await vote(b!, post.id, "-20");
    await expire(post.id);
    const p = (await a!.get<{ items: Post[] }>("/feed")).body.items.find((x) => x.id === post.id)!;
    expect([p.status, p.result!.avg]).toEqual(["closed", "-15"]);
    expect(await auraOf(d!.id)).toBe("-15");
  });

  it("idempotenza: cron, richieste e chiusure parallele assegnano l'aura UNA sola volta", async () => {
    const [a, b, , d] = await circle(4);
    const post = await createPost(a!, d!.id, String(T));
    await vote(b!, post.id, String(T - 1n));
    await expire(post.id);
    await Promise.all([
      closePostIfDue(env.DB, post.id),
      closePostIfDue(env.DB, post.id),
      runCron(),
      a!.get(`/posts/${post.id}`),
      b!.get("/feed"),
      closePostIfDue(env.DB, post.id),
      runCron(),
    ]);
    expect(await closePostIfDue(env.DB, post.id)).toBe("already_closed");
    await runCron();
    expect(await auraOf(d!.id)).toBe(String(T)); // (T + T − 1)/2 = T − 0,5 → T
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM aura_ledger WHERE post_id = ?").bind(post.id).first("n")).toBe(1);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM user_notifications WHERE post_id = ? AND type = 'vote_closed'").bind(post.id).first("n")).toBe(2);
  });

  it("chiusure concorrenti di post diversi sulla stessa persona: nessun aggiornamento perso", async () => {
    const [a, b, c, d] = await circle(4);
    const posts: Post[] = [];
    for (let i = 1; i <= 4; i++) {
      const v = String(BigInt(i) * (T / 4n));
      const p = await createPost(i % 2 ? a! : b!, d!.id, v);
      await vote(c!, p.id, v);
      posts.push(p);
      await expire(p.id);
    }
    await Promise.all(posts.map((p) => closePostIfDue(env.DB, p.id)));
    expect(await auraOf(d!.id)).toBe(String((10n * T) / 4n));
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM aura_ledger WHERE user_id = ?").bind(d!.id).first("n")).toBe(4);
  });

  it("numeri enormi: totale oltre 2^53 resta esatto; medie negative arrotondate lontano da zero", async () => {
    const [a, b, c, d] = await circle(4);
    const start = 2n ** 53n + 1n;
    await env.DB.prepare("UPDATE users SET aura = ?, aura_sort = ? WHERE id = ?").bind(start.toString(), Number(start), d!.id).run();
    const p1 = await createPost(a!, d!.id, "1");
    await vote(b!, p1.id, "2");
    await vote(c!, p1.id, "2"); // 5/3 → 2
    expect(await auraOf(d!.id)).toBe((start + 2n).toString());
    const p2 = await createPost(a!, d!.id, String(-T));
    await vote(b!, p2.id, String(-T));
    await vote(c!, p2.id, String(-T + 1n)); // −T + 1/3 → −T
    expect(await auraOf(d!.id)).toBe((start + 2n - T).toString());
    const p3 = await createPost(a!, d!.id, "-1");
    await vote(b!, p3.id, "-2");
    await expire(p3.id);
    await runCron(); // −1,5 → −2
    const final = start + 2n - T - 2n;
    expect(await auraOf(d!.id)).toBe(final.toString());
    const summary = await d!.get<{ aura: string }>("/me/summary");
    expect(summary.body.aura).toBe(final.toString());
  });

  it("regole lato server: voti fuori intervallo o non interi", async () => {
    const [a, b, c] = await circle(3);
    const post = await createPost(a!, c!.id, "10");
    for (const bad of ["1000000000001", "1.5", "1e3", 5, "  7"]) {
      expect((await b!.put(`/posts/${post.id}/vote`, { value: bad })).status).toBe(400);
    }
    expect((await a!.post("/posts", { targetUserId: c!.id, body: "x", proposedValue: "-1000000000001" })).status).toBe(400);
  });

  it("votazioni che ti aspettano (riepilogo per la Home)", async () => {
    const [a, b, , d] = await circle(4);
    await createPost(a!, d!.id, "1");
    await createPost(a!, b!.id, "1");
    expect((await b!.get<{ pendingVotes: number }>("/me/summary")).body.pendingVotes).toBe(1); // sul secondo b è l'interessato
    expect((await d!.get<{ pendingVotes: number }>("/me/summary")).body.pendingVotes).toBe(1);
    expect((await a!.get<{ pendingVotes: number }>("/me/summary")).body.pendingVotes).toBe(0); // ha già votato con la proposta
  });
});

describe("feed degli amici", () => {
  it("vedo i post scritti da un mio amico o su un mio amico; gli estranei no", async () => {
    const [a, b, c] = await circle(3); // a, b, c amici fra loro
    const x = await newUser(); // amico di a soltanto
    await befriend(a!, x);
    const stranger = await newUser();
    const onB = await createPost(a!, b!.id, "1", { body: "su b" });

    expect((await x.get<{ items: Post[] }>("/feed")).body.items.map((p) => p.id)).toEqual([onB.id]); // autore amico
    expect((await c!.get<{ items: Post[] }>("/feed")).body.items.map((p) => p.id)).toEqual([onB.id]);
    expect((await b!.get<{ items: Post[] }>("/feed")).body.items.map((p) => p.id)).toEqual([onB.id]); // su di me
    expect((await stranger.get<{ items: Post[] }>("/feed")).body.items).toEqual([]);
    expect((await stranger.get(`/posts/${onB.id}`)).status).toBe(404);
    expect((await stranger.put(`/posts/${onB.id}/vote`, { value: "1" })).status).toBe(404);
    // filtro per persona (profilo)
    expect((await c!.get<{ items: Post[] }>(`/feed?user=${a!.id}`)).body.items).toEqual([]);
    expect((await c!.get<{ items: Post[] }>(`/feed?user=${b!.id}`)).body.items).toHaveLength(1);
  });

  it("paginazione a cursore, in ordine cronologico inverso", async () => {
    const [a, , c] = await circle(3);
    const ids: string[] = [];
    for (let i = 0; i < 25; i++) ids.push((await createPost(a!, c!.id, String(i))).id);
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
