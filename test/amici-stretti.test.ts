import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { AppNotification, FriendsOverview, Page, Post, UserProfile } from "../src/shared/types";
import { auraOf, befriend, newUser, type User } from "./helpers";

const setClose = (owner: User, friend: User, close: boolean) => owner.put<{ close: boolean }>(`/friends/${friend.id}/close`, { close });

async function closePost(author: User, targetIds: string[], proposedValue?: string) {
  const res = await author.post<{ post: Post }>("/posts", { targetUserIds: targetIds, body: "Una cosa riservata", proposedValue, audience: "close" });
  if (res.status !== 201) throw new Error(`post non creato (${res.status}): ${JSON.stringify(res.body)}`);
  return res.body.post;
}

const sees = async (u: User, postId: string) => (await u.get(`/posts/${postId}`)).status === 200;
const inFeed = async (u: User, postId: string) => (await u.get<Page<Post>>("/feed")).body.items.some((p) => p.id === postId);
const notifiedAbout = async (u: User, postId: string) =>
  (await u.get<Page<AppNotification>>("/notifications")).body.items.filter((n) => n.postId === postId).map((n) => n.type);

describe("amici stretti", () => {
  it("si mettono solo i propri amici e la lista la vede solo chi la tiene", async () => {
    const a = await newUser();
    const c = await newUser();
    const e = await newUser();
    await befriend(a, c);

    expect((await setClose(a, c, true)).status).toBe(200);
    expect((await setClose(a, e, true)).status).toBe(403);
    expect((await a.get<FriendsOverview>("/friends")).body.closeIds).toEqual([c.id]);
    // c non sa di essere tra gli amici stretti di a
    expect((await c.get<FriendsOverview>("/friends")).body.closeIds).toEqual([]);

    expect((await setClose(a, c, false)).status).toBe(200);
    expect((await a.get<FriendsOverview>("/friends")).body.closeIds).toEqual([]);
  });

  it("un post «solo amici stretti» lo vedono autore, persone e amici stretti dell'autore che conoscono la persona", async () => {
    const a = await newUser(); // autore
    const b = await newUser(); // la persona del post
    const c = await newUser(); // amica stretta di a e amica di b
    const d = await newUser(); // amica di a e di b, ma non stretta
    const f = await newUser(); // amica stretta di a, ma non conosce b
    await befriend(a, b);
    await befriend(a, c);
    await befriend(a, d);
    await befriend(a, f);
    await befriend(b, c);
    await befriend(b, d);
    await setClose(a, c, true);
    await setClose(a, f, true);

    const post = await closePost(a, [b.id], "100");
    expect(post.closeFriends).toBe(true);
    expect(await auraOf(b.id)).toBe("100");

    expect(await sees(a, post.id)).toBe(true);
    expect(await sees(b, post.id)).toBe(true);
    expect(await sees(c, post.id)).toBe(true);
    expect(await sees(d, post.id)).toBe(false);
    expect(await sees(f, post.id)).toBe(false);
    expect(await inFeed(c, post.id)).toBe(true);
    expect(await inFeed(d, post.id)).toBe(false);

    // notifiche: la persona sì, gli amici stretti che la conoscono sì, gli altri no
    expect(await notifiedAbout(b, post.id)).toEqual(["post_about_you"]);
    expect(await notifiedAbout(c, post.id)).toEqual(["vote_needed"]);
    expect(await notifiedAbout(d, post.id)).toEqual([]);
    expect(await notifiedAbout(f, post.id)).toEqual([]);

    // aura: chi non lo vede non può darne
    expect((await d.put(`/posts/${post.id}/aura`, { value: "50" })).status).toBe(404);
    expect((await c.put(`/posts/${post.id}/aura`, { value: "50" })).status).toBe(200);
    expect(await auraOf(b.id)).toBe("150");

    // i numeri del profilo contano solo i post che chi guarda può vedere
    expect((await d.get<UserProfile>(`/users/${b.id}/profile`)).body.postsAboutCount).toBe(0);
    expect((await c.get<UserProfile>(`/users/${b.id}/profile`)).body.postsAboutCount).toBe(1);

    // tolta dalla lista, c non lo vede più, e la sua notifica sparisce (anche dal conteggio)
    const before = (await c.get<{ count: number }>("/notifications/unread-count")).body.count;
    await setClose(a, c, false);
    expect(await sees(c, post.id)).toBe(false);
    expect(await notifiedAbout(c, post.id)).toEqual([]);
    expect((await c.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(before - 1);
    // l'aura che aveva dato resta
    expect(await auraOf(b.id)).toBe("150");
  });

  it("i post normali non cambiano e togliere un amico lo toglie dagli amici stretti", async () => {
    const a = await newUser();
    const b = await newUser();
    const d = await newUser();
    await befriend(a, b);
    await befriend(b, d);
    const res = await a.post<{ post: Post }>("/posts", { targetUserIds: [b.id], body: "Normale", proposedValue: "10" });
    expect(res.body.post.closeFriends).toBe(false);
    expect(await sees(d, res.body.post.id)).toBe(true);

    await setClose(a, b, true);
    await setClose(b, a, true);
    expect((await a.delete(`/friends/${b.id}`)).status).toBe(200);
    const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM close_friends WHERE owner_id IN (?1, ?2)").bind(a.id, b.id).first<{ n: number }>();
    expect(left?.n).toBe(0);
  });
});
