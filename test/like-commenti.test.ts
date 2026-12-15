import { describe, expect, it } from "vitest";
import { pushContent } from "../src/worker/services/push";
import type { AppNotification, Comment, CommentLikes, Page } from "../src/shared/types";
import { circle, createPost } from "./helpers";

/** a scrive un post su c; b commenta. */
async function setup() {
  const [a, b, c] = await circle(3);
  const post = await createPost(a!, c!.id, "5", { body: "Evento" });
  const cm = (await b!.post<{ comment: Comment }>(`/posts/${post.id}/comments`, { body: "Che storia" })).body.comment;
  return { a: a!, b: b!, c: c!, post, cm };
}

type U = Awaited<ReturnType<typeof setup>>["a"];
const likesOf = async (u: U, all = true) =>
  (await u.get<Page<AppNotification>>(`/notifications${all ? "?likes=1" : ""}`)).body.items.filter((n) => n.type === "comment_like");
const unread = async (u: U, all = true) => (await u.get<{ count: number }>(`/notifications/unread-count${all ? "?likes=1" : ""}`)).body.count;

describe("chi ha messo «mi piace» a un commento (dalla 2.30.0)", () => {
  it("elenca le persone, dalla più recente", async () => {
    const { a, b, c, cm } = await setup();
    await a.put(`/comments/${cm.id}/like`);
    await c.put(`/comments/${cm.id}/like`);
    const r = await b.get<CommentLikes>(`/comments/${cm.id}/likes`);
    expect(r.status).toBe(200);
    expect(r.body.users.map((u) => u.id).sort()).toEqual([a.id, c.id].sort());
    expect(r.body.users[0]).toHaveProperty("displayName");
    expect((await b.get(`/comments/nope/likes`)).status).toBe(404);
  });

  it("chi ti ha bloccato o hai bloccato non compare", async () => {
    const { a, b, c, cm } = await setup();
    await a.put(`/comments/${cm.id}/like`);
    await c.put(`/comments/${cm.id}/like`);
    await c.post(`/users/${a.id}/block`);
    const r = await a.get<CommentLikes>(`/comments/${cm.id}/likes`);
    expect(r.body.users.map((u) => u.id)).toEqual([a.id]);
    expect((await b.get<CommentLikes>(`/comments/${cm.id}/likes`)).body.users).toHaveLength(2);
  });
});

describe("notifiche dei «mi piace» ai commenti (dalla 2.30.0)", () => {
  it("chi ha scritto il commento riceve la notifica, una sola anche togliendo e rimettendo", async () => {
    const { a, b, cm } = await setup();
    const before = await unread(b);
    await a.put(`/comments/${cm.id}/like`);
    const [n] = await likesOf(b);
    expect(n).toMatchObject({ type: "comment_like", actor: { id: a.id } });
    expect(await unread(b)).toBe(before + 1);
    // tolto: la notifica sparisce
    await a.put(`/comments/${cm.id}/like`);
    expect(await likesOf(b)).toHaveLength(0);
    expect(await unread(b)).toBe(before);
    // rimesso: torna la stessa, senza doppioni
    await a.put(`/comments/${cm.id}/like`);
    expect(await likesOf(b)).toHaveLength(1);
  });

  it("niente notifica per il like al proprio commento", async () => {
    const { b, cm } = await setup();
    await b.put(`/comments/${cm.id}/like`);
    expect(await likesOf(b)).toHaveLength(0);
  });

  it("i client vecchi (senza ?likes=1) non la ricevono", async () => {
    const { a, b, cm } = await setup();
    const before = await unread(b, false);
    await a.put(`/comments/${cm.id}/like`);
    const items = (await b.get<Page<AppNotification>>("/notifications")).body.items;
    expect(items.some((n) => (n.type as string) === "comment_like")).toBe(false);
    expect(await unread(b, false)).toBe(before);
  });

  it("aprendo il post diventa letta", async () => {
    const { a, b, post, cm } = await setup();
    await a.put(`/comments/${cm.id}/like`);
    expect((await likesOf(b))[0]?.read).toBe(false);
    await b.post("/notifications/read", { mentionPostIds: [post.id] });
    expect((await likesOf(b))[0]?.read).toBe(true);
  });

  it("la push dice chi e cita il commento", () => {
    const p = pushContent({ type: "comment_like", post_id: "p1", actor_name: "Anna", target_name: null, others: 0, comment_body: "Che storia" });
    expect(p).toMatchObject({ title: "❤️ A Anna piace il tuo commento", url: "/p/p1", tag: "lp1" });
    expect(p.body).toContain("Che storia");
  });
});
