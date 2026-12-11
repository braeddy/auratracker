import { describe, expect, it } from "vitest";
import { isSingleEmoji, REACTIONS_PER_USER_MAX, sortReactions } from "../src/shared/emoji";
import type { Comment, ReactionCount, VoteEntry } from "../src/shared/types";
import { circle, createPost, newUser } from "./helpers";

async function setup() {
  const [a, b, c] = await circle(3);
  const post = await createPost(a!, c!.id, "5", { body: "Evento" });
  return { a: a!, b: b!, c: c!, post };
}

describe("emoji (dalla 2.21.0)", () => {
  it("riconosce un'emoji sola, anche composta", () => {
    for (const e of ["🍆", "❤️", "👍🏽", "👨‍👩‍👧", "🏳️‍🌈", "🇮🇹", "1️⃣", "🏴‍☠️"]) expect(isSingleEmoji(e), e).toBe(true);
    for (const e of ["", "a", "ciao", "🔥🔥", "🔥 ", "12", "<b>"]) expect(isSingleEmoji(e), e).toBe(false);
  });

  it("ordina prima le cinque fisse, poi le altre dalla più usata", () => {
    const r = (emoji: string, count: number) => ({ emoji, count });
    expect(sortReactions([r("🍆", 1), r("💀", 1), r("🎉", 3), r("🔥", 1)]).map((x) => x.emoji)).toEqual(["🔥", "💀", "🎉", "🍆"]);
  });
});

describe("reazioni con un'emoji a scelta (dalla 2.21.0)", () => {
  it("si mette e si toglie, dopo le fisse, al massimo REACTIONS_PER_USER_MAX a testa", async () => {
    const { a, b, post } = await setup();
    const put = (u: typeof a, e: string) => u.put<{ reactions: ReactionCount[] }>(`/posts/${post.id}/reactions/${encodeURIComponent(e)}`);
    await put(b, "🍆");
    const r = await put(a, "👑");
    expect(r.body.reactions.map((x) => x.emoji)).toEqual(["👑", "🍆"]);
    expect((await put(b, "🍆")).body.reactions.map((x) => x.emoji)).toEqual(["👑"]);
    const many = ["😀", "😃", "😄", "😁", "😆", "😅", "🤣", "🙂", "🙃"];
    for (const e of many.slice(0, REACTIONS_PER_USER_MAX - 1)) expect((await put(a, e)).status).toBe(200);
    // con 👑 sono già REACTIONS_PER_USER_MAX: la prossima va oltre il limite
    expect((await put(a, many[REACTIONS_PER_USER_MAX - 1]!)).status).toBe(400);
    // toglierne una si può sempre
    expect((await put(a, "👑")).status).toBe(200);
  });

  it("accanto all'aura data compaiono le reazioni della stessa persona", async () => {
    const { a, b, post } = await setup();
    expect((await b.put(`/posts/${post.id}/aura`, { value: "10" })).status).toBe(200);
    await b.put(`/posts/${post.id}/reactions/${encodeURIComponent("🔥")}`);
    await b.put(`/posts/${post.id}/reactions/${encodeURIComponent("🎉")}`);
    const votes = (await a.get<{ votes: VoteEntry[] }>(`/posts/${post.id}/aura`)).body.votes;
    expect(votes.find((v) => v.user.id === b.id)?.reactions).toEqual(["🔥", "🎉"]);
    expect(votes.find((v) => v.user.id === a.id)?.reactions).toEqual([]);
  });
});

describe("«mi piace» ai commenti (dalla 2.21.0)", () => {
  it("si mette e si toglie, con il conteggio, anche sul proprio commento", async () => {
    const { a, b, c, post } = await setup();
    const cm = (await b.post<{ comment: Comment }>(`/posts/${post.id}/comments`, { body: "bello" })).body.comment;
    expect(cm).toMatchObject({ likes: 0, liked: false });
    expect((await a.put(`/comments/${cm.id}/like`)).body).toEqual({ likes: 1, liked: true });
    expect((await b.put(`/comments/${cm.id}/like`)).body).toEqual({ likes: 2, liked: true });
    let list = (await c.get<{ comments: Comment[] }>(`/posts/${post.id}/comments`)).body.comments;
    expect(list[0]).toMatchObject({ likes: 2, liked: false });
    expect((await a.put(`/comments/${cm.id}/like`)).body).toEqual({ likes: 1, liked: false });
    list = (await b.get<{ comments: Comment[] }>(`/posts/${post.id}/comments`)).body.comments;
    expect(list[0]).toMatchObject({ likes: 1, liked: true });
  });

  it("chi non vede il post non mette «mi piace»; eliminato il commento, spariscono", async () => {
    const { a, b, post } = await setup();
    const cm = (await b.post<{ comment: Comment }>(`/posts/${post.id}/comments`, { body: "ciao" })).body.comment;
    const out = await newUser();
    expect((await out.put(`/comments/${cm.id}/like`)).status).toBe(404);
    expect((await a.put(`/comments/nessuno/like`)).status).toBe(404);
    await a.put(`/comments/${cm.id}/like`);
    expect((await b.delete(`/comments/${cm.id}`)).status).toBe(200);
    expect((await a.put(`/comments/${cm.id}/like`)).status).toBe(404);
  });
});
