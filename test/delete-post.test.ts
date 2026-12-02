import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { GroupDetail, MemberProfile, Post } from "../src/shared/types";
import { newUser } from "./helpers";

async function group(n = 4) {
  const users = [];
  for (let i = 0; i < n; i++) users.push(await newUser());
  const g = (await users[0]!.post<{ group: GroupDetail }>("/groups", { name: "Elimina" })).body.group;
  for (const u of users.slice(1)) await u.post(`/invites/${g.inviteCode}/join`);
  return { g, users };
}

/** a (admin) pubblica su d, b e c votano: la votazione si chiude con media = v. */
async function closedPost(g: GroupDetail, users: Awaited<ReturnType<typeof newUser>>[], author: number, v: string) {
  const [, b, c, d] = users;
  const by = users[author]!;
  const p = (await by.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: d!.id, body: `post ${v}`, proposedValue: v })).body.post;
  for (const u of [users[0], b, c]) if (u !== by) await u!.put(`/posts/${p.id}/vote`, { value: v });
  return p;
}

describe("eliminare un post", () => {
  it("può farlo l'autore o un admin, non gli altri membri", async () => {
    const { g, users } = await group(4);
    const [a, b, c, d] = users;
    const p = (await b!.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: d!.id, body: "x", proposedValue: "5" })).body.post;
    expect((await c!.delete(`/posts/${p.id}`)).status).toBe(403);
    expect((await d!.delete(`/posts/${p.id}`)).status).toBe(403);
    expect((await (await newUser()).delete(`/posts/${p.id}`)).status).toBe(403);
    expect((await b!.delete(`/posts/${p.id}`)).status).toBe(200);
    expect((await a!.get(`/posts/${p.id}`)).status).toBe(404);
    // voti e notifiche spariscono con il post
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM votes WHERE post_id = ?").bind(p.id).first("n")).toBe(0);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM notifications WHERE post_id = ?").bind(p.id).first("n")).toBe(0);

    const p2 = (await c!.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: d!.id, body: "y", proposedValue: "5" })).body.post;
    expect((await a!.delete(`/posts/${p2.id}`)).status).toBe(200); // a è admin
  });

  it("se la votazione era chiusa toglie l'aura assegnata e ricalcola lo storico", async () => {
    const { g, users } = await group(4);
    const [a, , , d] = users;
    const first = await closedPost(g, users, 0, "1000");
    await closedPost(g, users, 0, "-300");
    let prof = (await a!.get<MemberProfile>(`/groups/${g.id}/members/${d!.id}/profile`)).body;
    expect(prof.member.aura).toBe("700");
    expect(prof.history.map((h) => h.total)).toEqual(["0", "1000", "700"]);

    expect((await a!.delete(`/posts/${first.id}`)).status).toBe(200);
    prof = (await a!.get<MemberProfile>(`/groups/${g.id}/members/${d!.id}/profile`)).body;
    expect(prof.member.aura).toBe("-300");
    expect(prof.history.map((h) => h.total)).toEqual(["0", "-300"]);
    expect(prof.bestGain).toBeNull();
  });

  it("l'endpoint della versione risponde senza login", async () => {
    const res = await (await newUser()).get<{ version: string; build: string }>("/version");
    expect(res.status).toBe(200);
    expect(typeof res.body.version).toBe("string");
  });
});
