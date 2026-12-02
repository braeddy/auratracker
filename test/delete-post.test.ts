import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { UserProfile } from "../src/shared/types";
import { auraOf, circle, createPost, newUser, type User } from "./helpers";

async function closedPost(author: User, voters: User[], targetId: string, v: string) {
  const p = await createPost(author, targetId, v, { body: `post ${v}` });
  for (const u of voters) await u.put(`/posts/${p.id}/vote`, { value: v });
  return p;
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
    for (const t of ["feed_votes", "feed_post_voters", "feed_comments", "user_notifications"]) {
      expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE post_id = ?`).bind(p.id).first("n")).toBe(0);
    }
  });

  it("se la votazione era chiusa toglie l'aura assegnata e ricalcola lo storico", async () => {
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

  it("l'endpoint della versione risponde senza login", async () => {
    const res = await (await newUser()).get<{ version: string; build: string }>("/version");
    expect(res.status).toBe(200);
    expect(typeof res.body.version).toBe("string");
  });
});
