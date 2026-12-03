import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { AppNotification, Page, Post, UserProfile } from "../src/shared/types";
import worker from "../src/worker/index";
import { auraOf, befriend, circle, newUser, type User } from "./helpers";

const give = (u: User, postId: string, value: string) => u.put<{ post: Post }>(`/posts/${postId}/aura`, { value });

async function createMulti(author: User, targetIds: string[], proposedValue?: string) {
  const res = await author.post<{ post: Post }>("/posts", { targetUserIds: targetIds, body: "Hanno fatto qualcosa insieme", proposedValue });
  if (res.status !== 201) throw new Error(`post non creato (${res.status}): ${JSON.stringify(res.body)}`);
  return res.body.post;
}

async function runCron() {
  const ctx = createExecutionContext();
  await worker.scheduled(createScheduledController({ cron: "*/5 * * * *", scheduledTime: Date.now() }), env, ctx);
  await waitOnExecutionContext(ctx);
}

const events = async (userId: string) =>
  (await env.DB.prepare("SELECT delta, total_after FROM aura_events WHERE user_id = ? ORDER BY rowid").bind(userId).all<{ delta: string; total_after: string }>())
    .results;

describe("post su più persone", () => {
  it("l'aura dell'autore va a ciascuna persona; gli altri danno solo a chi è loro amico", async () => {
    const [a, b, c] = await circle(3);
    const d = await newUser(); // amica solo di b
    const e = await newUser(); // amica di b e di c
    await befriend(d, b!);
    await befriend(e, b!, c!);

    const post = await createMulti(a!, [b!.id, c!.id], "100");
    expect(post.people.map((u) => u.id)).toEqual([b!.id, c!.id]);
    expect(post.target.id).toBe(b!.id);
    expect([post.auraTotal, post.giversCount, post.myAura]).toEqual(["100", 1, "100"]);
    expect([await auraOf(b!.id), await auraOf(c!.id)]).toEqual(["100", "100"]);

    // d è amica solo di b: la sua aggiunta va solo a b
    const asD = (await d.get<{ post: Post }>(`/posts/${post.id}`)).body.post;
    expect([asD.canGive, asD.recipientIds]).toEqual([true, [b!.id]]);
    await give(d, post.id, "50");
    expect([await auraOf(b!.id), await auraOf(c!.id)]).toEqual(["150", "100"]);
    await give(d, post.id, "-20");
    expect(await auraOf(b!.id)).toBe("80");

    // e è amica di entrambe
    await give(e, post.id, "10");
    expect([await auraOf(b!.id), await auraOf(c!.id)]).toEqual(["90", "110"]);

    // togliere l'aggiunta la toglie a tutti
    const removed = (await e.delete<{ post: Post }>(`/posts/${post.id}/aura`)).body.post;
    expect(removed.myAura).toBeNull();
    expect([await auraOf(b!.id), await auraOf(c!.id)]).toEqual(["80", "100"]);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM feed_vote_shares WHERE voter_id = ?").bind(e.id).first<{ n: number }>())!.n).toBe(0);

    // le persone del post non danno aura, nemmeno alle altre
    expect((await give(b!, post.id, "5")).status).toBe(403);
    expect((await b!.get<{ post: Post }>(`/posts/${post.id}`)).body.post.canGive).toBe(false);

    // lo storico di ciascuno ha i suoi movimenti
    expect((await events(b!.id)).map((x) => x.total_after)).toEqual(["100", "150", "80", "90", "80"]);
    expect((await events(c!.id)).map((x) => x.total_after)).toEqual(["100", "110", "100"]);
  });

  it("visibilità, notifiche, feed e numeri del profilo contano tutte le persone", async () => {
    const [a, b, c] = await circle(3);
    const f = await newUser(); // amica solo di c
    await befriend(f, c!);
    const stranger = await newUser();
    const post = await createMulti(a!, [b!.id, c!.id], "1");

    expect((await f.get(`/posts/${post.id}`)).status).toBe(200);
    expect((await stranger.get(`/posts/${post.id}`)).status).toBe(404);

    const nc = (await c!.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nc.map((n) => n.type)).toEqual(["post_about_you"]);
    const nf = (await f.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nf.map((n) => [n.type, n.target?.id, n.othersCount])).toEqual([["vote_needed", b!.id, 1]]);

    const aboutC = (await f.get<Page<Post>>(`/feed?user=${c!.id}`)).body.items;
    expect(aboutC.map((p) => p.id)).toEqual([post.id]);
    expect((await a!.get<Page<Post>>(`/feed?author=${a!.id}`)).body.items.map((p) => p.id)).toEqual([post.id]);
    expect((await a!.get<UserProfile>(`/users/${c!.id}/profile`)).body.postsAboutCount).toBe(1);
  });

  it("con «Io» tra le persone l'autore non dà aura; chi non è amico non si può scegliere", async () => {
    const [a, b] = await circle(2);
    const x = await newUser(); // amica di a e di b
    await befriend(x, a!, b!);
    const post = await createMulti(a!, [a!.id, b!.id]);
    expect([post.auraTotal, post.canGive]).toEqual(["0", false]);
    expect((await give(a!, post.id, "5")).status).toBe(403);
    await give(x, post.id, "7");
    expect([await auraOf(a!.id), await auraOf(b!.id)]).toEqual(["7", "7"]);
    // nel profilo di a il post sta tra quelli «su» di lui, non tra gli «scritti»
    expect((await a!.get<Page<Post>>(`/feed?author=${a!.id}`)).body.items).toEqual([]);

    const notFriend = await newUser();
    const res = await a!.post("/posts", { targetUserIds: [b!.id, notFriend.id], body: "x", proposedValue: "1" });
    expect(res.status).toBe(403);
    const many = await circle(11);
    const tooMany = await many[0]!.post("/posts", { targetUserIds: many.slice(1).map((u) => u.id).concat(many[0]!.id), body: "x" });
    expect(tooMany.status).toBe(400);
  });

  it("eliminare il post toglie l'aura a tutte le persone", async () => {
    const [a, b, c, d] = await circle(4);
    const post = await createMulti(a!, [b!.id, c!.id], "100");
    await give(d!, post.id, "-30");
    const other = await createMulti(a!, [c!.id, b!.id], "5"); // movimento successivo
    expect([await auraOf(b!.id), await auraOf(c!.id)]).toEqual(["75", "75"]);
    expect((await a!.delete(`/posts/${post.id}`)).status).toBe(200);
    expect([await auraOf(b!.id), await auraOf(c!.id)]).toEqual(["5", "5"]);
    expect((await events(c!.id)).map((x) => x.total_after)).toEqual(["5"]);
    expect((await a!.get(`/posts/${other.id}`)).status).toBe(200);
  });

  it("il cron somma le parti rimaste indietro", async () => {
    const [a, b, c, d] = await circle(4);
    const post = await createMulti(a!, [b!.id, c!.id], "10");
    // un'aggiunta salvata ma non ancora sommata (per es. richiesta interrotta)
    await env.DB.batch([
      env.DB.prepare("INSERT INTO feed_votes (post_id, user_id, value, applied, created_at, updated_at) VALUES (?, ?, '20', '20', 0, 0)").bind(post.id, d!.id),
      env.DB.prepare("INSERT INTO feed_vote_shares (post_id, voter_id, user_id, value, applied, updated_at) VALUES (?, ?, ?, '20', NULL, 0)").bind(post.id, d!.id, b!.id),
      env.DB.prepare("INSERT INTO feed_vote_shares (post_id, voter_id, user_id, value, applied, updated_at) VALUES (?, ?, ?, '20', NULL, 0)").bind(post.id, d!.id, c!.id),
    ]);
    await runCron();
    expect([await auraOf(b!.id), await auraOf(c!.id)]).toEqual(["30", "30"]);
    await runCron(); // niente doppioni
    expect([await auraOf(b!.id), await auraOf(c!.id)]).toEqual(["30", "30"]);
  });
});
