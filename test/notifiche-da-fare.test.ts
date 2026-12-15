import { describe, expect, it } from "vitest";
import type { AppNotification, NotificationTodo, Page, Post } from "../src/shared/types";
import { circle, createPost, newUser, type User } from "./helpers";

// PNG minimo valido (1x1)
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
  (ch) => ch.charCodeAt(0),
);

const todo = async (u: User) => (await u.get<NotificationTodo>("/notifications/todo")).body.items;
const list = async (u: User) => (await u.get<Page<AppNotification>>("/notifications")).body.items;

describe("notifiche: «Da fare» e come è finita (2.30.0)", () => {
  it("un post su un amico è da fare finché non dai aura, poi diventa «hai dato»", async () => {
    const [a, b, c] = await circle(3);
    const post = await createPost(a!, c!.id, "10");

    const t = await todo(b!);
    expect(t.map((n) => [n.id, n.type, n.postId, n.actor?.id, n.target?.id, n.todo])).toEqual([[`v:${post.id}`, "vote_needed", post.id, a!.id, c!.id, true]]);
    const [n1] = await list(b!);
    expect(n1).toMatchObject({ type: "vote_needed", todo: true });
    expect(n1!.outcome).toBeUndefined();
    // il numero della Home dice lo stesso
    expect((await b!.get<{ pendingVotes: number }>("/me/summary")).body.pendingVotes).toBe(1);

    await b!.put(`/posts/${post.id}/aura`, { value: "25" });
    expect(await todo(b!)).toEqual([]);
    const [n2] = await list(b!);
    expect(n2!.todo).toBeUndefined();
    expect(n2).toMatchObject({ outcome: "voted", myAura: "25" });
    // chi è nel post o l'ha scritto non ha niente da fare
    expect(await todo(a!)).toEqual([]);
    expect(await todo(c!)).toEqual([]);
  });

  it("la richiesta d'amicizia è da fare finché non rispondi; poi sparisce", async () => {
    const a = await newUser();
    const b = await newUser();
    const d = await newUser();
    expect((await a.post(`/friends/${b.id}`)).status).toBe(200);
    expect((await d.post(`/friends/${b.id}`)).status).toBe(200);

    const t = await todo(b);
    expect(t.map((n) => [n.id, n.type, n.actor?.id, n.postId])).toEqual([
      [`fr:${d.id}`, "friend_request", d.id, null],
      [`fr:${a.id}`, "friend_request", a.id, null],
    ]);
    expect(await todo(a)).toEqual([]); // chi chiede non ha niente da fare

    await b.post(`/friends/${a.id}`); // accetta
    await b.delete(`/friends/${d.id}`); // rifiuta
    expect(await todo(b)).toEqual([]);
    // accettata o rifiutata, la notifica sparisce (come prima)
    expect((await list(b)).filter((n) => n.type === "friend_request")).toEqual([]);
  });

  it("le foto da approvare sono da fare; dopo la risposta resta l'esito", async () => {
    const [a, c, e] = await circle(3);
    const up = await a!.upload("/uploads", PNG);
    const res = await a!.post<{ post: Post }>("/posts", { targetUserIds: [c!.id, e!.id], body: "guardate", proposedValue: "10", imageKeys: [up.body.key] });
    expect(res.status).toBe(201);
    const post = res.body.post;

    const t = await todo(c!);
    expect(t.map((n) => [n.type, n.postId, n.actor?.id])).toEqual([["media_consent", post.id, a!.id]]);
    expect((await list(c!))[0]).toMatchObject({ type: "media_consent", todo: true });

    await c!.post(`/posts/${post.id}/consenso`, { approve: true });
    await e!.post(`/posts/${post.id}/consenso`, { approve: false });
    expect(await todo(c!)).toEqual([]);
    expect((await list(c!)).find((n) => n.type === "media_consent")).toMatchObject({ outcome: "approved" });
    expect((await list(e!)).find((n) => n.type === "media_consent")).toMatchObject({ outcome: "rejected" });
  });

  it("niente da fare da chi è bloccato", async () => {
    const a = await newUser();
    const b = await newUser();
    await a.post(`/friends/${b.id}`);
    await b.post(`/users/${a.id}/block`);
    expect(await todo(b)).toEqual([]);
  });
});
