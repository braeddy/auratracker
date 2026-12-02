import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { GroupDetail, Post, VoteEntry } from "../src/shared/types";
import worker from "../src/worker/index";
import { closePostIfDue } from "../src/worker/services/voting";
import { newUser } from "./helpers";

type U = Awaited<ReturnType<typeof newUser>>;
const T = 1_000_000_000_000n;

/** Gruppo con `n` membri; il primo è l'admin. */
async function setupGroup(n: number) {
  const users: U[] = [];
  for (let i = 0; i < n; i++) users.push(await newUser());
  const g = (await users[0]!.post<{ group: GroupDetail }>("/groups", { name: "Test" })).body.group;
  for (const u of users.slice(1)) await u.post(`/invites/${g.inviteCode}/join`);
  return { g, users };
}

async function createPost(author: U, groupId: string, targetId: string, proposedValue: string) {
  const res = await author.post<{ post: Post }>(`/groups/${groupId}/posts`, { targetUserId: targetId, body: "È successo qualcosa", proposedValue });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.post;
}

const vote = (u: U, postId: string, value: string) => u.put<{ post: Post }>(`/posts/${postId}/vote`, { value });

async function auraOf(groupId: string, userId: string) {
  const r = await env.DB.prepare("SELECT aura, aura_sort FROM group_members WHERE group_id = ? AND user_id = ?")
    .bind(groupId, userId)
    .first<{ aura: string; aura_sort: number }>();
  return r!;
}

async function expire(postId: string) {
  await env.DB.prepare("UPDATE posts SET closes_at = ? WHERE id = ?").bind(Date.now() - 1, postId).run();
}

async function runCron() {
  const ctx = createExecutionContext();
  await worker.scheduled(createScheduledController({ cron: "*/5 * * * *", scheduledTime: Date.now() }), env, ctx);
  await waitOnExecutionContext(ctx);
}

describe("post e votazioni", () => {
  it("segretezza: durante la votazione si vede solo quanti hanno votato, mai i valori né la media", async () => {
    const { g, users } = await setupGroup(4);
    const [a, b, c, d] = users as [U, U, U, U];
    const post = await createPost(a, g.id, d.id, "123456789");
    expect(post.votersCount).toBe(1); // il voto proposto conta come voto dell'autore
    expect(post.eligibleCount).toBe(3);
    expect(post.proposedValue).toBe("123456789"); // l'autore vede il proprio

    const vb = await vote(b, post.id, "987654321");
    expect(vb.status).toBe(200);
    expect(vb.body.post.votersCount).toBe(2);
    expect(vb.body.post.myVote).toBe("987654321");
    expect(vb.body.post.result).toBeNull();

    // C non vede i voti altrui in nessuna risposta.
    const asC = await c.get(`/posts/${post.id}`);
    const feedC = await c.get(`/groups/${g.id}/posts`);
    for (const raw of [JSON.stringify(asC.body), JSON.stringify(feedC.body)]) {
      expect(raw).not.toContain("123456789");
      expect(raw).not.toContain("987654321");
    }
    expect((await c.get(`/posts/${post.id}/votes`)).status).toBe(403);

    // Il membro interessato non può votare.
    const vd = await vote(d, post.id, "5");
    expect(vd.status).toBe(403);
    expect((await d.get<{ post: Post }>(`/posts/${post.id}`)).body.post.canVote).toBe(false);
  });

  it("si chiude appena votano tutti gli aventi diritto; media arrotondata sommata all'aura; dopo si vedono i voti", async () => {
    const { g, users } = await setupGroup(4);
    const [a, b, c, d] = users as [U, U, U, U];
    const post = await createPost(a, g.id, d.id, "100");
    await vote(b, post.id, "201");
    await vote(b, post.id, "300"); // modifica del voto finché è aperta
    const last = await vote(c, post.id, "-1");
    expect(last.body.post.status).toBe("closed");
    // (100 + 300 − 1) / 3 = 133
    expect(last.body.post.result).toEqual({ avg: "133", voters: 3, min: "-1", max: "300" });
    expect((await auraOf(g.id, d.id)).aura).toBe("133");

    const votes = await d.get<{ votes: VoteEntry[] }>(`/posts/${post.id}/votes`);
    expect(votes.status).toBe(200);
    expect(votes.body.votes.map((v) => v.value).sort()).toEqual(["-1", "100", "300"]);

    // Dopo la chiusura non si vota più.
    expect((await vote(b, post.id, "1")).status).toBe(409);
  });

  it("quorum: con meno di 2 votanti alla scadenza il post è 'non valido' e non assegna aura (chiusura via cron)", async () => {
    const { g, users } = await setupGroup(3);
    const [a, , c] = users as [U, U, U];
    const post = await createPost(a, g.id, c.id, "1000000");
    await expire(post.id);
    await runCron();
    const after = (await a.get<{ post: Post }>(`/posts/${post.id}`)).body.post;
    expect(after.status).toBe("invalid");
    expect(after.result).toBeNull();
    expect(after.votersCount).toBe(1);
    expect((await auraOf(g.id, c.id)).aura).toBe("0");
  });

  it("chiusura pigra: aprendo il feed i post scaduti vengono chiusi", async () => {
    const { g, users } = await setupGroup(4);
    const [a, b, , d] = users as [U, U, U, U];
    const post = await createPost(a, g.id, d.id, "-10");
    await vote(b, post.id, "-20");
    await expire(post.id);
    const feed = await a.get<{ items: Post[] }>(`/groups/${g.id}/posts`);
    const p = feed.body.items.find((x) => x.id === post.id)!;
    expect(p.status).toBe("closed");
    expect(p.result!.avg).toBe("-15");
    expect((await auraOf(g.id, d.id)).aura).toBe("-15");
  });

  it("idempotenza: cron, richieste utente e chiusure parallele assegnano l'aura UNA sola volta", async () => {
    const { g, users } = await setupGroup(4);
    const [a, b, , d] = users as [U, U, U, U];
    const post = await createPost(a, g.id, d.id, String(T));
    await vote(b, post.id, String(T - 1n));
    await expire(post.id);

    await Promise.all([
      closePostIfDue(env.DB, post.id),
      closePostIfDue(env.DB, post.id),
      runCron(),
      a.get(`/posts/${post.id}`),
      b.get(`/groups/${g.id}/posts`),
      closePostIfDue(env.DB, post.id),
      runCron(),
    ]);
    // e ancora, a chiusura avvenuta
    expect(await closePostIfDue(env.DB, post.id)).toBe("already_closed");
    await runCron();

    // (T + T − 1) / 2 = T − 0,5 → arrotondato lontano da zero = T
    expect((await auraOf(g.id, d.id)).aura).toBe(String(T));
    const hist = await env.DB.prepare("SELECT COUNT(*) AS n FROM aura_history WHERE post_id = ?").bind(post.id).first<{ n: number }>();
    expect(hist!.n).toBe(1);
    const notif = await env.DB.prepare("SELECT COUNT(*) AS n FROM notifications WHERE post_id = ? AND type = 'vote_closed'").bind(post.id).first<{ n: number }>();
    expect(notif!.n).toBe(2); // destinatario + autore, una volta sola
  });

  it("chiusure concorrenti di post diversi sullo stesso membro: nessun aggiornamento perso", async () => {
    const { g, users } = await setupGroup(4);
    const [a, b, c, d] = users as [U, U, U, U];
    const posts: Post[] = [];
    for (let i = 1; i <= 4; i++) {
      const v = String(BigInt(i) * (T / 4n)); // 250 Mld, 500 Mld, 750 Mld, 1000 Mld
      const p = await createPost(i % 2 ? a : b, g.id, d.id, v);
      await vote(c, p.id, v);
      posts.push(p);
      await expire(p.id);
    }
    await Promise.all(posts.map((p) => closePostIfDue(env.DB, p.id)));
    // 250 + 500 + 750 + 1000 Mld = 2500 Mld (senza aggiornamenti persi)
    expect((await auraOf(g.id, d.id)).aura).toBe(String((10n * T) / 4n));
    const hist = await env.DB.prepare("SELECT COUNT(*) AS n FROM aura_history WHERE user_id = ?").bind(d.id).first<{ n: number }>();
    expect(hist!.n).toBe(4);
  });

  it("numeri enormi: totale oltre 2^53 resta esatto; medie negative arrotondate correttamente", async () => {
    const { g, users } = await setupGroup(4);
    const [a, b, c, d] = users as [U, U, U, U];
    // 2^53 + 1 = 9.007.199.254.740.993 non è rappresentabile come number JS.
    const start = 2n ** 53n + 1n;
    await env.DB.prepare("UPDATE group_members SET aura = ?, aura_sort = ? WHERE group_id = ? AND user_id = ?")
      .bind(start.toString(), Number(start), g.id, d.id)
      .run();

    const p1 = await createPost(a, g.id, d.id, "1");
    await vote(b, p1.id, "2");
    await vote(c, p1.id, "2"); // media 5/3 = 1,67 → 2
    expect((await auraOf(g.id, d.id)).aura).toBe((start + 2n).toString());

    const p2 = await createPost(a, g.id, d.id, String(-T));
    await vote(b, p2.id, String(-T));
    await vote(c, p2.id, String(-T + 1n)); // media −T + 1/3 → −T (−999.999.999.999,67 → −1.000.000.000.000)
    expect((await auraOf(g.id, d.id)).aura).toBe((start + 2n - T).toString());

    const p3 = await createPost(a, g.id, d.id, "-1");
    await vote(b, p3.id, "-2");
    await expire(p3.id);
    await runCron(); // media −1,5 → −2
    const final = start + 2n - T - 2n;
    const row = await auraOf(g.id, d.id);
    expect(row.aura).toBe(final.toString());
    expect(row.aura_sort).toBeCloseTo(Number(final), -3);

    // Le API restituiscono l'aura come stringa esatta.
    const grp = await d.get<{ group: GroupDetail }>(`/groups/${g.id}`);
    expect(grp.body.group.myAura).toBe(final.toString());
    expect(typeof grp.body.group.myAura).toBe("string");
  });

  it("regole lato server: voti fuori intervallo o non interi, post altrui, ritardatari", async () => {
    const { g, users } = await setupGroup(3);
    const [a, b, c] = users as [U, U, U];
    const post = await createPost(a, g.id, c.id, "10");
    for (const bad of ["1000000000001", "1.5", "1e3", 5, "  7"]) {
      expect((await b.put(`/posts/${post.id}/vote`, { value: bad })).status).toBe(400);
    }
    const late = await newUser();
    await late.post(`/invites/${g.inviteCode}/join`);
    expect((await vote(late, post.id, "1")).status).toBe(403);

    const outsider = await newUser();
    expect((await vote(outsider, post.id, "1")).status).toBe(403);
    expect((await outsider.get(`/groups/${g.id}/posts`)).status).toBe(403);

    // Proposta fuori intervallo
    const bad = await a.post(`/groups/${g.id}/posts`, { targetUserId: c.id, body: "x", proposedValue: "-1000000000001" });
    expect(bad.status).toBe(400);
  });

  it("servono almeno 2 aventi diritto per pubblicare", async () => {
    const { g, users } = await setupGroup(2);
    const [a, b] = users as [U, U];
    const res = await a.post<{ error: { message: string } }>(`/groups/${g.id}/posts`, { targetUserId: b.id, body: "x", proposedValue: "1" });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/almeno 2/);
  });

  it("post su sé stessi: la proposta non conta come voto", async () => {
    const { g, users } = await setupGroup(3);
    const [a, b, c] = users as [U, U, U];
    const post = await createPost(a, g.id, a.id, String(T));
    expect(post.votersCount).toBe(0);
    expect(post.canVote).toBe(false);
    await vote(b, post.id, "10");
    const closed = (await vote(c, post.id, "20")).body.post;
    expect(closed.status).toBe("closed");
    expect(closed.result!.avg).toBe("15");
  });

  it("feed con paginazione a cursore, in ordine cronologico inverso", async () => {
    const { g, users } = await setupGroup(3);
    const [a, , c] = users as [U, U, U];
    const ids: string[] = [];
    for (let i = 0; i < 25; i++) ids.push((await createPost(a, g.id, c.id, String(i))).id);
    const p1 = await a.get<{ items: Post[]; nextCursor: string }>(`/groups/${g.id}/posts`);
    expect(p1.body.items).toHaveLength(20);
    expect(p1.body.nextCursor).toBeTruthy();
    const p2 = await a.get<{ items: Post[]; nextCursor: string | null }>(`/groups/${g.id}/posts?cursor=${p1.body.nextCursor}`);
    expect(p2.body.items).toHaveLength(5);
    expect(p2.body.nextCursor).toBeNull();
    const all = [...p1.body.items, ...p2.body.items].map((p) => p.id);
    expect(new Set(all).size).toBe(25);
    expect(all[0]).toBe(ids.at(-1));
  });
});
