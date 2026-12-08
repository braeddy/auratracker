import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { Client, auraOf, circle, createPost, newUser } from "./helpers";

const PASSWORD = "password-sicura";
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 10, 73, 68, 65, 84, 120, 156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
const count = async (sql: string, ...binds: unknown[]) => (await env.DB.prepare(sql).bind(...binds).first<number>("n"))!;

describe("eliminare l'account", () => {
  it("chiede la password giusta", async () => {
    const a = await newUser();
    const wrong = await a.post<{ error: { fields?: Record<string, string> } }>("/me/delete", { password: "sbagliata" });
    expect(wrong.status).toBe(403);
    expect(wrong.body.error.fields?.password).toBeTruthy();
    expect((await a.post("/me/delete", {})).status).toBe(400);
    expect((await a.get("/me")).status).toBe(200);
  });

  it("cancella l'utente, i suoi post e quelli su di lui, e chiude la sessione", async () => {
    const [a, b, c] = await circle(3);
    const written = await createPost(a!, b!.id, "300");
    const about = await createPost(b!, a!.id, "200");
    const multi = await b!.post<{ post: { id: string } }>("/posts", { targetUserIds: [a!.id, c!.id], body: "insieme", proposedValue: "100" });
    expect(multi.status).toBe(201);
    await c!.post(`/posts/${written.id}/comments`, { body: "ciao" });
    expect(await auraOf(b!.id)).toBe("300");
    expect(await auraOf(c!.id)).toBe("100");

    const res = await a!.post("/me/delete", { password: PASSWORD });
    expect(res.status).toBe(200);
    expect(await count("SELECT COUNT(*) AS n FROM users WHERE id = ?", a!.id)).toBe(0);
    for (const id of [written.id, about.id, multi.body.post.id]) {
      expect(await count("SELECT COUNT(*) AS n FROM feed_posts WHERE id = ?", id)).toBe(0);
    }
    // l'aura che quei post avevano portato agli altri è tolta
    expect(await auraOf(b!.id)).toBe("0");
    expect(await auraOf(c!.id)).toBe("0");
    expect(await count("SELECT COUNT(*) AS n FROM friendships WHERE user_a = ?1 OR user_b = ?1", a!.id)).toBe(0);
    // la sessione non vale più e non si può più entrare
    expect((await a!.get("/me")).status).toBe(401);
    expect((await new Client().post("/auth/login", { username: a!.username, password: PASSWORD })).status).toBe(401);
    // lo username torna libero
    expect((await b!.get<{ available: boolean }>(`/me/username-available?u=${a!.username}`)).body.available).toBe(true);
  });

  it("toglie l'aura che aveva dato sui post degli altri (anche con più persone)", async () => {
    const [a, b, c, d] = await circle(4);
    const single = await createPost(b!, c!.id, "100");
    expect((await a!.put(`/posts/${single.id}/aura`, { value: "500" })).status).toBe(200);
    const multi = await b!.post<{ post: { id: string } }>("/posts", { targetUserIds: [c!.id, d!.id], body: "due", proposedValue: "10" });
    expect((await a!.put(`/posts/${multi.body.post.id}/aura`, { value: "-40" })).status).toBe(200);
    expect(await auraOf(c!.id)).toBe("570");
    expect(await auraOf(d!.id)).toBe("-30");

    expect((await a!.post("/me/delete", { password: PASSWORD })).status).toBe(200);
    expect(await auraOf(c!.id)).toBe("110");
    expect(await auraOf(d!.id)).toBe("10");
    // i post degli altri restano, senza le sue aggiunte
    expect((await b!.get(`/posts/${single.id}`)).status).toBe(200);
    expect(await count("SELECT COUNT(*) AS n FROM feed_votes WHERE user_id = ?", a!.id)).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM feed_vote_shares WHERE voter_id = ?", a!.id)).toBe(0);
    // lo storico di c torna coerente con la sua aura
    const last = await env.DB.prepare("SELECT total_after FROM aura_events WHERE user_id = ? ORDER BY rowid DESC LIMIT 1").bind(c!.id).first<string>("total_after");
    expect(last).toBe("110");
  });

  it("cancella la foto profilo e i file caricati", async () => {
    const a = await newUser();
    const up = await a.upload("/me/avatar", PNG);
    expect(up.status).toBe(200);
    const key = (await env.DB.prepare("SELECT avatar_key FROM users WHERE id = ?").bind(a.id).first<string>("avatar_key"))!;
    expect(await env.BUCKET.head(key)).not.toBeNull();

    expect((await a.post("/me/delete", { password: PASSWORD })).status).toBe(200);
    expect(await count("SELECT COUNT(*) AS n FROM uploads WHERE user_id = ?", a.id)).toBe(0);
    await new Promise((r) => setTimeout(r, 50));
    expect(await env.BUCKET.head(key)).toBeNull();
  });

  it("un gruppo vecchio creato da lui passa a un altro membro", async () => {
    const [a, b] = await circle(2);
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO groups (id, name, invite_code, created_by, created_at) VALUES ('g-el', 'Vecchio', 'cod-el', ?, ?)").bind(a!.id, now),
      env.DB.prepare("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES ('g-el', ?, 'admin', ?)").bind(a!.id, now),
      env.DB.prepare("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES ('g-el', ?, 'member', ?)").bind(b!.id, now + 1),
      env.DB.prepare("INSERT INTO groups (id, name, invite_code, created_by, created_at) VALUES ('g-solo', 'Solo', 'cod-solo', ?, ?)").bind(a!.id, now),
    ]);
    expect((await a!.post("/me/delete", { password: PASSWORD })).status).toBe(200);
    expect(await env.DB.prepare("SELECT created_by FROM groups WHERE id = 'g-el'").first<string>("created_by")).toBe(b!.id);
    expect(await count("SELECT COUNT(*) AS n FROM groups WHERE id = 'g-solo'")).toBe(0);
  });
});
