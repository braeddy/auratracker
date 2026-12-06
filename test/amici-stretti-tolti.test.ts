import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../src/worker/index";
import { auraOf, circle, createPost } from "./helpers";

// Gli amici stretti (2.10.0–2.11.0) sono stati tolti nella 2.12.0: i post pubblicati così spariscono e il cron li elimina.
describe("amici stretti tolti (dalla 2.12.0)", () => {
  it("un vecchio post «amici stretti» non lo vede nessuno e il cron lo elimina togliendo l'aura", async () => {
    const [a, b, c] = await circle(3);
    const normal = await createPost(a!, b!.id, "100");
    const close = await createPost(a!, b!.id, "300");
    expect((await c!.put(`/posts/${close.id}/aura`, { value: "50" })).status).toBe(200);
    expect(await auraOf(b!.id)).toBe("450");
    // come lo salvava la 2.10.0
    await env.DB.prepare("UPDATE feed_posts SET audience = 'close' WHERE id = ?").bind(close.id).run();

    for (const u of [a!, b!, c!]) {
      expect((await u.get(`/posts/${close.id}`)).status).toBe(404);
      const feed = await u.get<{ items: Array<{ id: string }> }>("/feed");
      expect(feed.body.items.map((p) => p.id)).toEqual([normal.id]);
    }

    const ctx = createExecutionContext();
    await worker.scheduled(createScheduledController({ cron: "*/5 * * * *" }), env, ctx);
    await waitOnExecutionContext(ctx);
    expect(await env.DB.prepare("SELECT 1 FROM feed_posts WHERE id = ?").bind(close.id).first()).toBeNull();
    expect(await auraOf(b!.id)).toBe("100");
    expect((await a!.get(`/posts/${normal.id}`)).status).toBe(200);
  });

  it("le app vecchie: un post «amici stretti» viene rifiutato, e la lista degli amici ha ancora closeIds vuoto", async () => {
    const [a, b] = await circle(2);
    const res = await a!.post("/posts", { targetUserId: b!.id, body: "segreto", proposedValue: "10", audience: "close" });
    expect(res.status).toBe(400);
    expect((await a!.post("/posts", { targetUserId: b!.id, body: "normale", proposedValue: "10", audience: "friends" })).status).toBe(201);
    const friends = await a!.get<{ closeIds: string[] }>("/friends");
    expect(friends.body.closeIds).toEqual([]);
    expect((await a!.put(`/friends/${b!.id}/close`, { close: true })).status).toBe(404);
  });
});
