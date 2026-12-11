import { describe, expect, it } from "vitest";
import type { Comment, Post, ReactionCount } from "../src/shared/types";
import { circle, createPost, newUser } from "./helpers";

async function setup() {
  const [a, b, c] = await circle(3);
  const post = await createPost(a!, c!.id, "5", { body: "Evento" });
  return { a: a!, b: b!, c: c!, post };
}

describe("commenti e reazioni", () => {
  it("commenti: creazione, elenco in ordine, limiti di lunghezza, contenuto non interpretato", async () => {
    const { a, b, post } = await setup();
    const html = "<img src=x onerror=alert(1)>";
    expect((await a.post(`/posts/${post.id}/comments`, { body: "primo" })).status).toBe(201);
    expect((await b.post(`/posts/${post.id}/comments`, { body: html })).status).toBe(201);
    expect((await b.post(`/posts/${post.id}/comments`, { body: "x".repeat(301) })).status).toBe(400);
    expect((await b.post(`/posts/${post.id}/comments`, { body: "   " })).status).toBe(400);
    const list = await a.get<{ comments: Comment[] }>(`/posts/${post.id}/comments`);
    expect(list.body.comments.map((c) => c.body)).toEqual(["primo", html]); // salvato così com'è, React lo escapa
    expect((await a.get<{ post: Post }>(`/posts/${post.id}`)).body.post.commentCount).toBe(2);
  });

  it("un commento lo elimina chi l'ha scritto o l'autore del post", async () => {
    const { a, b, c, post } = await setup();
    const cb = (await b.post<{ comment: Comment }>(`/posts/${post.id}/comments`, { body: "di b" })).body.comment;
    expect((await c.delete(`/comments/${cb.id}`)).status).toBe(403);
    expect((await a.delete(`/comments/${cb.id}`)).status).toBe(200); // a ha scritto il post
    const cc = (await c.post<{ comment: Comment }>(`/posts/${post.id}/comments`, { body: "di c" })).body.comment;
    expect((await b.delete(`/comments/${cc.id}`)).status).toBe(403);
    expect((await c.delete(`/comments/${cc.id}`)).status).toBe(200);
  });

  it("reazioni: attiva/disattiva, conteggi, solo emoji", async () => {
    const { a, b, post } = await setup();
    const fire = encodeURIComponent("🔥");
    let r = await a.put<{ reactions: ReactionCount[] }>(`/posts/${post.id}/reactions/${fire}`);
    expect(r.body.reactions).toEqual([{ emoji: "🔥", count: 1, mine: true }]);
    await b.put(`/posts/${post.id}/reactions/${fire}`);
    r = await b.put(`/posts/${post.id}/reactions/${encodeURIComponent("💀")}`);
    expect(r.body.reactions).toEqual([
      { emoji: "🔥", count: 2, mine: true },
      { emoji: "💀", count: 1, mine: true },
    ]);
    r = await a.put(`/posts/${post.id}/reactions/${fire}`); // toggle off
    expect(r.body.reactions[0]).toEqual({ emoji: "🔥", count: 1, mine: false });
    // dalla 2.21.0 vale qualunque emoji, ma una sola e solo emoji
    expect((await a.put(`/posts/${post.id}/reactions/${encodeURIComponent("abc")}`)).status).toBe(400);
    expect((await a.put(`/posts/${post.id}/reactions/${encodeURIComponent("🔥🔥")}`)).status).toBe(400);
    const p = (await b.get<{ post: Post }>(`/posts/${post.id}`)).body.post;
    expect(p.reactions.find((x) => x.emoji === "💀")?.mine).toBe(true);
  });

  it("chi non è amico né dell'autore né della persona interessata non vede né commenta", async () => {
    const { post } = await setup();
    const out = await newUser();
    expect((await out.get(`/posts/${post.id}/comments`)).status).toBe(404);
    expect((await out.post(`/posts/${post.id}/comments`, { body: "ciao" })).status).toBe(404);
    expect((await out.put(`/posts/${post.id}/reactions/${encodeURIComponent("🔥")}`)).status).toBe(404);
  });
});
