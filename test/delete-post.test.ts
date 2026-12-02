import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { UserProfile } from "../src/shared/types";
import { auraOf, circle, createPost, newUser, type User } from "./helpers";

/** Post con l'aura dell'autore (che si somma subito). */
async function closedPost(author: User, _others: User[], targetId: string, v: string) {
  return createPost(author, targetId, v, { body: `post ${v}` });
}

describe("eliminare un post", () => {
  it("può farlo solo chi l'ha scritto", async () => {
    const [a, b, c, d] = await circle(4);
    const p = await createPost(b!, d!.id, "5");
    await a!.post(`/posts/${p.id}/comments`, { body: "ciao" });
    expect((await c!.delete(`/posts/${p.id}`)).status).toBe(403);
    expect((await d!.delete(`/posts/${p.id}`)).status).toBe(403);
    expect((await (await newUser()).delete(`/posts/${p.id}`)).status).toBe(404);
    expect((await b!.delete(`/posts/${p.id}`)).status).toBe(200);
    expect((await a!.get(`/posts/${p.id}`)).status).toBe(404);
    // voti, aventi diritto, commenti e notifiche spariscono con il post
    for (const t of ["feed_votes", "aura_events", "feed_comments", "user_notifications"]) {
      expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE post_id = ?`).bind(p.id).first("n")).toBe(0);
    }
  });

  it("toglie l'aura che il post aveva portato e ricalcola lo storico", async () => {
    const [a, b, c, d] = await circle(4);
    const first = await closedPost(a!, [b!, c!], d!.id, "1000");
    await closedPost(a!, [b!, c!], d!.id, "-300");
    let prof = (await a!.get<UserProfile>(`/users/${d!.id}/profile`)).body;
    expect(prof.aura).toBe("700");
    expect(prof.history.map((h) => h.total)).toEqual(["0", "1000", "700"]);

    expect((await a!.delete(`/posts/${first.id}`)).status).toBe(200);
    prof = (await a!.get<UserProfile>(`/users/${d!.id}/profile`)).body;
    expect(prof.aura).toBe("-300");
    expect(await auraOf(d!.id)).toBe("-300");
    expect(prof.history.map((h) => h.total)).toEqual(["0", "-300"]);
    expect(prof.bestGain).toBeNull();
  });

  it("con più aggiunte (anche cambiate) le toglie tutte e sposta i totali dei movimenti successivi", async () => {
    const [a, b, c, d] = await circle(4);
    const first = await createPost(a!, d!.id, "100");
    await b!.put(`/posts/${first.id}/aura`, { value: "50" });
    await b!.put(`/posts/${first.id}/aura`, { value: "70" });
    const second = await createPost(c!, d!.id, "5");
    expect(await auraOf(d!.id)).toBe("175");
    expect((await a!.delete(`/posts/${first.id}`)).status).toBe(200);
    expect(await auraOf(d!.id)).toBe("5");
    const prof = (await a!.get<UserProfile>(`/users/${d!.id}/profile`)).body;
    expect(prof.history.map((h) => h.total)).toEqual(["0", "5"]);
    expect(prof.bestGain).toEqual({ postId: second.id, delta: "5" });
  });

  it("l'endpoint della versione risponde senza login", async () => {
    const res = await (await newUser()).get<{ version: string; build: string }>("/version");
    expect(res.status).toBe(200);
    expect(typeof res.body.version).toBe("string");
  });
});
