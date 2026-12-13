import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { extractMentions, mentionAtCaret, splitMentions } from "../src/shared/mentions";
import type { AppNotification, Comment, Page, Post } from "../src/shared/types";
import { pushContent } from "../src/worker/services/push";
import { approveMedia, befriend, circle, newUser, type User } from "./helpers";

// PNG minimo valido (1x1)
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
  (ch) => ch.charCodeAt(0),
);

async function uploadPhotos(u: User, n: number) {
  const keys: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = await u.upload("/uploads", PNG);
    expect(r.status).toBe(201);
    keys.push(r.body.key!);
  }
  return keys;
}

const notifications = async (u: User) => (await u.get<Page<AppNotification>>("/notifications")).body.items;
const unread = async (u: User) => (await u.get<{ count: number }>("/notifications/unread-count")).body.count;

describe("più foto per post (2.18.0)", () => {
  it("pubblica fino a 10 foto, le mostra in ordine e le serve a chi vede il post", async () => {
    const [a, b, c] = await circle(3);
    const stranger = await newUser();
    const keys = await uploadPhotos(a!, 3);
    const res = await a!.post<{ post: Post }>("/posts", { targetUserIds: [c!.id], body: "x", proposedValue: "10", imageKeys: keys });
    expect(res.status).toBe(201);
    const post = await approveMedia(res.body.post, c!);
    expect(post.media?.map((m) => m.url)).toEqual(keys.map((k) => `/api/files/${k}`));
    expect(post.media?.every((m) => m.type === "image")).toBe(true);
    expect(post.imageUrl).toBe(`/api/files/${keys[0]}`);

    // nel feed e nella pagina del post
    const feed = (await b!.get<Page<Post>>("/feed")).body.items.find((p) => p.id === post.id);
    expect(feed?.media).toHaveLength(3);
    expect((await b!.get<{ post: Post }>(`/posts/${post.id}`)).body.post.media).toHaveLength(3);

    // la terza foto si vede da chi vede il post, non da un estraneo
    expect((await b!.raw(post.media![2]!.url)).status).toBe(200);
    expect((await stranger.raw(post.media![2]!.url)).status).toBe(403);
  });

  it("rifiuta foto di altri, già usate, doppie o più di 10", async () => {
    const [a, b, c] = await circle(3);
    const [mine] = await uploadPhotos(a!, 1);
    const [theirs] = await uploadPhotos(b!, 1);
    const post = (n: unknown) => a!.post("/posts", { targetUserIds: [c!.id], body: "x", proposedValue: "1", imageKeys: n });
    expect((await post([mine, theirs])).status).toBe(400);
    expect((await post([mine, mine])).status).toBe(400);
    expect((await post(Array.from({ length: 11 }, (_, i) => `posts/${a!.id}/${i}.jpg`))).status).toBe(400);
    expect((await post([mine])).status).toBe(201);
    expect((await post([mine])).status).toBe(400); // già allegata
  });

  it("eliminando il post spariscono tutte le foto", async () => {
    const [a, , c] = await circle(3);
    const keys = await uploadPhotos(a!, 2);
    const post = (await a!.post<{ post: Post }>("/posts", { targetUserIds: [c!.id], body: "x", proposedValue: "1", imageKeys: keys })).body.post;
    expect((await a!.delete(`/posts/${post.id}`)).status).toBe(200);
    for (const k of keys) {
      expect(await env.BUCKET.head(k)).toBeNull();
      expect(await env.DB.prepare("SELECT 1 FROM uploads WHERE key = ?").bind(k).first()).toBeNull();
    }
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM feed_post_media WHERE post_id = ?").bind(post.id).first("n")).toBe(0);
  });

  it("con una foto sola niente righe in feed_post_media, come prima", async () => {
    const [a, , c] = await circle(3);
    const [k] = await uploadPhotos(a!, 1);
    const post = (await a!.post<{ post: Post }>("/posts", { targetUserIds: [c!.id], body: "x", proposedValue: "1", imageKey: k })).body.post;
    expect(post.media).toHaveLength(1);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM feed_post_media WHERE post_id = ?").bind(post.id).first("n")).toBe(0);
  });
});

describe("menzioni nei commenti (2.18.0)", () => {
  it("riconosce le @ giuste", () => {
    expect(extractMentions("ciao @Marco_1 e @anna.b, scrivi a x@mail.it @marco_1 @ab")).toEqual(["marco_1", "anna.b"]);
    expect(splitMentions("ehi @luca!")).toEqual([{ text: "ehi " }, { mention: "luca", text: "@luca" }, { text: "!" }]);
    expect(mentionAtCaret("ciao @lu", 8)).toEqual({ start: 5, query: "lu" });
    expect(mentionAtCaret("mail@lu", 7)).toBeNull();
  });

  it("avvisa chi è citato e vede il post, non l'autore, chi non lo vede né chi è bloccato", async () => {
    const [a, b, c] = await circle(3); // c è la persona del post, a e b suoi amici
    const stranger = await newUser();
    const blocked = await newUser();
    await befriend(blocked, c!);
    const post = (await a!.post<{ post: Post }>("/posts", { targetUserIds: [c!.id], body: "x", proposedValue: "1" })).body.post;
    await blocked.post(`/users/${a!.id}/block`);

    const body = `@${b!.username} @${a!.username} @${stranger.username} @${blocked.username} @nessuno_qui guarda!`;
    const res = await a!.post<{ comment: Comment }>(`/posts/${post.id}/comments`, { body });
    expect(res.status).toBe(201);
    expect(res.body.comment.mentions?.map((u) => u.id).sort()).toEqual([a!.id, b!.id, blocked.id, stranger.id].sort());

    const rows = await env.DB.prepare("SELECT user_id FROM mention_notifications WHERE post_id = ?").bind(post.id).all<{ user_id: string }>();
    expect(rows.results.map((r) => r.user_id)).toEqual([b!.id]);

    const list = await notifications(b!);
    const n = list.find((x) => x.type === "comment_mention");
    expect(n?.actor?.id).toBe(a!.id);
    expect(n?.postId).toBe(post.id);
    expect((await notifications(stranger)).length).toBe(0);

    // i commenti hanno le persone citate, per mostrarle come link
    const comments = (await b!.get<{ comments: Comment[] }>(`/posts/${post.id}/comments`)).body.comments;
    expect(comments[0]!.mentions?.map((u) => u.username).sort()).toEqual([a!.username, b!.username, blocked.username, stranger.username].sort());
  });

  it("si leggono aprendo il post, tutte insieme o per id; spariscono col commento", async () => {
    const [a, b, c] = await circle(3);
    const post = (await a!.post<{ post: Post }>("/posts", { targetUserIds: [c!.id], body: "x", proposedValue: "1" })).body.post;
    const before = await unread(b!);
    const com = (await a!.post<{ comment: Comment }>(`/posts/${post.id}/comments`, { body: `@${b!.username} ciao` })).body.comment;
    expect(await unread(b!)).toBe(before + 1);

    // vedere il post nel feed (postIds) non basta: i commenti si vedono solo nella pagina del post
    await b!.post("/notifications/read", { postIds: [post.id] });
    expect((await notifications(b!)).find((x) => x.type === "comment_mention")?.read).toBe(false);
    await b!.post("/notifications/read", { mentionPostIds: [post.id] });
    expect((await notifications(b!)).find((x) => x.type === "comment_mention")?.read).toBe(true);

    // per id e «tutte»
    await a!.post(`/posts/${post.id}/comments`, { body: `ancora @${b!.username}` });
    const id = (await notifications(b!)).find((x) => x.type === "comment_mention" && !x.read)!.id;
    await b!.post("/notifications/read", { ids: [id] });
    expect(await unread(b!)).toBe(0);
    await a!.post(`/posts/${post.id}/comments`, { body: `e ancora @${b!.username}` });
    await b!.post("/notifications/read", {});
    expect(await unread(b!)).toBe(0);

    // eliminando il commento la sua notifica se ne va
    await a!.delete(`/comments/${com.id}`);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM mention_notifications WHERE comment_id = ?").bind(com.id).first("n")).toBe(0);
  });

  it("la push dice chi ha citato e apre il post", () => {
    const p = pushContent({ type: "comment_mention", post_id: "p1", actor_name: "Marco", target_name: null, others: 0, comment_body: "guarda  qui\n@anna" });
    expect(p).toEqual({ title: "💬 Marco ti ha citato", body: "«guarda qui @anna»", url: "/p/p1", tag: "mp1" });
  });
});
