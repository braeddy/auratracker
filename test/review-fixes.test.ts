import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { GroupDetail, Post } from "../src/shared/types";
import { circle, Client, createPost, newUser } from "./helpers";

async function group(n = 3) {
  const users = [];
  for (let i = 0; i < n; i++) users.push(await newUser());
  const g = (await users[0]!.post<{ group: GroupDetail }>("/groups", { name: "Revisione" })).body.group;
  for (const u of users.slice(1)) await u.post(`/invites/${g.inviteCode}/join`);
  return { g, users };
}

describe("correzioni della revisione di sicurezza", () => {
  it("un post vecchio con votazione non valida non mostra i voti e non accetta aura", async () => {
    const [a, b, , d] = await circle(4);
    const post = await createPost(a!, d!.id, "-500");
    await env.DB.prepare("UPDATE feed_posts SET status = 'invalid', result_voters = 1 WHERE id = ?").bind(post.id).run();
    const p = (await d!.get<{ post: Post }>(`/posts/${post.id}`)).body.post;
    expect([p.status, p.canGive]).toEqual(["invalid", false]);
    expect((await d!.get<{ votes: unknown[] }>(`/posts/${post.id}/aura`)).body.votes).toEqual([]);
    expect((await b!.put(`/posts/${post.id}/aura`, { value: "1" })).status).toBe(409);
  });

  it("i tentativi di indovinare un codice invito sono limitati", async () => {
    const u = await newUser();
    let last = 0;
    for (let i = 0; i < 21; i++) last = (await u.get(`/invites/ZZZZZZ${String(i).padStart(2, "0")}`)).status;
    expect(last).toBe(429);
  });

  it("i nuovi codici invito hanno 8 caratteri e quelli da 6 restano accettati dallo schema", async () => {
    const { g, users } = await group(1);
    expect(g.inviteCode).toMatch(/^[A-Z0-9]{8}$/);
    expect((await users[0]!.get("/invites/ABC123")).status).toBe(404);
  });

  it("il limite di login regge anche con richieste in parallelo", async () => {
    const u = await newUser();
    const attacker = new Client("10.9.9.9");
    const results = await Promise.all(
      Array.from({ length: 12 }, () => attacker.post("/auth/login", { username: u.username, password: "sbagliata-123" })),
    );
    const guesses = results.filter((r) => r.status === 401).length;
    expect(guesses).toBeLessThanOrEqual(5);
    expect(results.some((r) => r.status === 429)).toBe(true);
  });

  it("registrazioni limitate per IP", async () => {
    const c = new Client("10.8.8.8");
    let last = 0;
    for (let i = 0; i < 11; i++) {
      last = (await c.post("/auth/register", { username: `massa_${i}_${Math.random().toString(36).slice(2, 6)}`, displayName: "x", password: "password-sicura" })).status;
    }
    expect(last).toBe(429);
  });
});
