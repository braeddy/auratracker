import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { Page, Post } from "../src/shared/types";
import { befriend, circle, createPost, newUser, type User } from "./helpers";

// Il feed (riscritto nella 2.22.0 e ancora nella 2.22.1) deve trovare tutti i post visibili,
// qualunque sia la strada per cui lo sono.
const feedIds = async (u: User, qs = "") => (await u.get<Page<Post>>(`/feed${qs}`)).body.items.map((p) => p.id);

describe("feed con meno righe lette (dalla 2.22.0)", () => {
  it("trova i post visibili per ogni strada: autore, persona, altre persone, voto dato", async () => {
    const [a, b, c] = await circle(3);
    const d = await newUser(); // amico solo di c
    await befriend(c!, d);
    const e = await newUser(); // amico solo di d
    await befriend(d, e);

    // d è la seconda persona del post: lo vede chi è amico di d (e), anche se non è amico di b
    const multi = (await a!.post<{ post: Post }>("/posts", { targetUserIds: [b!.id, c!.id], body: "insieme", proposedValue: "1" })).body.post;
    const onD = await createPost(c!, d.id, "2", { body: "su d" });

    expect(await feedIds(a!)).toEqual([multi.id]); // autore
    expect(await feedIds(b!)).toEqual([multi.id]); // persona del post
    expect(await feedIds(d)).toEqual([onD.id, multi.id]); // persona di onD, amico di c in multi
    expect(await feedIds(e)).toEqual([onD.id]); // amico della persona

    // tolta l'amicizia non lo vede più, a meno che fosse tra i votanti salvati dei post vecchi (feed_post_voters)
    await e.delete(`/friends/${d.id}`);
    expect(await feedIds(e)).toEqual([]);
    await env.DB.prepare("INSERT INTO feed_post_voters (post_id, user_id) VALUES (?, ?)").bind(onD.id, e.id).run();
    expect(await feedIds(e)).toEqual([onD.id]);

    const stranger = await newUser();
    expect(await feedIds(stranger)).toEqual([]);
  });

  it("filtri per persona e per autore con la paginazione", async () => {
    const [a, b, c] = await circle(3);
    for (let i = 0; i < 22; i++) await createPost(a!, b!.id, "1");
    const onC = await createPost(b!, c!.id, "1");

    const p1 = await c!.get<Page<Post>>(`/feed?user=${b!.id}`);
    expect(p1.body.items).toHaveLength(20);
    const p2 = await c!.get<Page<Post>>(`/feed?user=${b!.id}&cursor=${p1.body.nextCursor}`);
    expect(p2.body.items).toHaveLength(2);
    expect(p2.body.nextCursor).toBeNull();
    expect(await feedIds(b!, `?author=${b!.id}`)).toEqual([onC.id]);
  });

  it("dalla 2.32.0: con tanti post recenti di altre cerchie la Home passa ai post della propria cerchia", async () => {
    const [a, b] = await circle(2);
    const mine: string[] = [];
    for (let i = 0; i < 22; i++) mine.unshift((await createPost(a!, b!.id, "1")).id);
    // 120 post più recenti tra due sconosciuti: tra gli ultimi del sito non ce n'è nessuno di a
    const [x, y] = await circle(2);
    const seed = await createPost(x!, y!.id, "1");
    await env.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 120)
       INSERT INTO feed_posts (id, author_id, target_user_id, body, proposed_value, status, created_at, closes_at)
       SELECT 'altro-' || i, author_id, target_user_id, body, proposed_value, status, created_at + i, closes_at FROM feed_posts, n WHERE id = ?`,
    ).bind(seed.id).run();

    const p1 = await a!.get<Page<Post>>("/feed");
    expect(p1.body.items.map((p) => p.id)).toEqual(mine.slice(0, 20));
    const p2 = await a!.get<Page<Post>>(`/feed?cursor=${p1.body.nextCursor}`);
    expect(p2.body.items.map((p) => p.id)).toEqual(mine.slice(20));
    expect(p2.body.nextCursor).toBeNull();
    // e chi è della cerchia degli sconosciuti vede i suoi, dai più recenti
    const px = await x!.get<Page<Post>>("/feed");
    expect(px.body.items[0]!.id).toBe("altro-120");
    expect(px.body.items).toHaveLength(20);
  });
});
