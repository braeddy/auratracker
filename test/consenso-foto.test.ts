import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { AppNotification, Page, Post } from "../src/shared/types";
import { expireAwaitingPosts } from "../src/worker/services/mediaConsent";
import { pushContent } from "../src/worker/services/push";
import { auraOf, circle, newUser, type User } from "./helpers";

// PNG minimo valido (1x1)
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
  (ch) => ch.charCodeAt(0),
);

async function photo(u: User) {
  const r = await u.upload("/uploads", PNG);
  expect(r.status).toBe(201);
  return r.body.key!;
}

async function postWithPhoto(author: User, people: User[], value = "10", n = 1) {
  const keys: string[] = [];
  for (let i = 0; i < n; i++) keys.push(await photo(author));
  const res = await author.post<{ post: Post }>("/posts", { targetUserIds: people.map((p) => p.id), body: "guardate qua", proposedValue: value, imageKeys: keys });
  expect(res.status).toBe(201);
  return { post: res.body.post, keys };
}

const feedIds = async (u: User) => (await u.get<Page<Post>>("/feed")).body.items.map((p) => p.id);
const getPost = async (u: User, id: string) => u.get<{ post: Post }>(`/posts/${id}`);
const notifications = async (u: User) => (await u.get<Page<AppNotification>>("/notifications")).body.items;
const decide = (u: User, id: string, approve: boolean) => u.post<{ post: Post }>(`/posts/${id}/consenso`, { approve });

describe("consenso per foto e video (2.23.0)", () => {
  it("un post con la foto di un altro aspetta il suo sì: lo vedono solo autore e persona, niente aura", async () => {
    const [a, b, c] = await circle(3);
    const before = await auraOf(c!.id);
    const { post } = await postWithPhoto(a!, [c!]);
    expect(post.awaiting?.pending.map((u) => u.id)).toEqual([c!.id]);
    expect(post.awaiting?.mine).toBeNull();
    expect(post.canGive).toBe(false);

    // l'amico b non lo vede (né nel feed né aprendolo), la persona sì
    expect(await feedIds(b!)).not.toContain(post.id);
    expect((await getPost(b!, post.id)).status).toBe(404);
    expect((await b!.raw(post.imageUrl!)).status).toBe(403);
    const seen = (await getPost(c!, post.id)).body.post;
    expect(seen.awaiting?.mine).toBe("pending");
    expect((await c!.raw(post.imageUrl!)).status).toBe(200);

    // l'aura dell'autore non arriva e nessuno può darne
    expect(await auraOf(c!.id)).toBe(before);
    expect((await b!.put(`/posts/${post.id}/aura`, { value: "5" })).status).toBe(404);

    // la persona riceve la richiesta (non «post su di te»), b niente ancora
    const nc = await notifications(c!);
    expect(nc.map((n) => n.type)).toEqual(["media_consent"]);
    expect(nc[0]!.postId).toBe(post.id);
    expect((await notifications(b!)).some((n) => n.postId === post.id)).toBe(false);
  });

  it("se approva esce con la foto: aura, notifiche e feed degli amici", async () => {
    const [a, b, c] = await circle(3);
    const before = BigInt(await auraOf(c!.id));
    const { post } = await postWithPhoto(a!, [c!], "10");
    const res = await decide(c!, post.id, true);
    expect(res.status).toBe(200);
    expect(res.body.post.awaiting).toBeNull();
    expect(res.body.post.media).toHaveLength(1);
    expect(BigInt(await auraOf(c!.id))).toBe(before + 10n);
    expect(await feedIds(b!)).toContain(post.id);
    expect((await notifications(b!)).some((n) => n.type === "vote_needed" && n.postId === post.id)).toBe(true);
    expect((await notifications(c!)).some((n) => n.type === "post_about_you" && n.postId === post.id)).toBe(true);
    // ora l'amico può dare aura
    expect((await b!.put(`/posts/${post.id}/aura`, { value: "5" })).status).toBe(200);
    // non si decide due volte
    expect((await decide(c!, post.id, false)).status).toBe(409);
  });

  it("se rifiuta esce senza foto, e le foto spariscono", async () => {
    const [a, b, c] = await circle(3);
    const { post, keys } = await postWithPhoto(a!, [c!], "10", 2);
    const res = await decide(c!, post.id, false);
    expect(res.status).toBe(200);
    expect(res.body.post.awaiting).toBeNull();
    expect(res.body.post.media).toEqual([]);
    expect(res.body.post.imageUrl).toBeNull();
    expect(res.body.post.body).toBe("guardate qua");
    expect(await feedIds(b!)).toContain(post.id);
    expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM uploads WHERE key IN (?, ?)`).bind(...keys).first("n")).toBe(0);
  });

  it("con più persone ognuna decide per sé: basta un no per togliere le foto", async () => {
    const [a, c, d] = await circle(3);
    const { post } = await postWithPhoto(a!, [c!, d!]);
    expect(post.awaiting?.pending).toHaveLength(2);
    // solo chi è nel post può decidere, e solo per sé
    const e = await newUser();
    expect((await decide(e, post.id, true)).status).toBe(404);
    const afterC = await decide(c!, post.id, true);
    expect(afterC.body.post.awaiting?.pending.map((u) => u.id)).toEqual([d!.id]);
    expect(afterC.body.post.awaiting?.mine).toBe("approved");
    const afterD = await decide(d!, post.id, false);
    expect(afterD.body.post.awaiting).toBeNull();
    expect(afterD.body.post.media).toEqual([]);
  });

  it("senza risposta entro 7 giorni esce senza foto", async () => {
    const [a, b, c] = await circle(3);
    const { post } = await postWithPhoto(a!, [c!]);
    const now = Date.now();
    expect(await expireAwaitingPosts(env, now)).toBe(0); // troppo presto
    expect(await expireAwaitingPosts(env, now + 7 * 24 * 60 * 60 * 1000 + 1000)).toBeGreaterThanOrEqual(1);
    const p = (await getPost(b!, post.id)).body.post;
    expect(p.awaiting).toBeNull();
    expect(p.media).toEqual([]);
    expect(await env.DB.prepare("SELECT status FROM post_media_consents WHERE post_id = ?").bind(post.id).first("status")).toBe("expired");
  });

  it("niente attesa per le foto solo dell'autore, o senza foto", async () => {
    const [a, c] = await circle(2);
    const self = await a!.post<{ post: Post }>("/posts", { targetUserIds: [a!.id], body: "io", imageKeys: [await photo(a!)] });
    expect(self.status).toBe(201);
    expect(self.body.post.awaiting).toBeNull();
    const text = await a!.post<{ post: Post }>("/posts", { targetUserIds: [c!.id], body: "solo testo", proposedValue: "1" });
    expect(text.body.post.awaiting).toBeNull();
  });

  it("con le foto di altri serve un testo", async () => {
    const [a, c] = await circle(2);
    const res = await a!.post("/posts", { targetUserIds: [c!.id], body: "", proposedValue: "1", imageKeys: [await photo(a!)] });
    expect(res.status).toBe(400);
  });

  it("dopo, chi è nel post può togliere foto e video (non il post)", async () => {
    const [a, b, c] = await circle(3);
    const { post } = await postWithPhoto(a!, [c!]);
    await decide(c!, post.id, true);
    expect((await getPost(c!, post.id)).body.post.canRemoveMedia).toBe(true);
    expect((await getPost(b!, post.id)).body.post.canRemoveMedia).toBe(false);
    expect((await b!.delete(`/posts/${post.id}/media`)).status).toBe(403);
    const res = await c!.delete<{ post: Post }>(`/posts/${post.id}/media`);
    expect(res.status).toBe(200);
    expect(res.body.post.media).toEqual([]);
    expect(res.body.post.canRemoveMedia).toBe(false);
    expect((await c!.delete(`/posts/${post.id}/media`)).status).toBe(409);
    // il post resta
    expect(await feedIds(b!)).toContain(post.id);
  });

  it("carosello: si scelgono le foto da tenere, le altre spariscono", async () => {
    const [a, b, c] = await circle(3);
    const { post, keys } = await postWithPhoto(a!, [c!], "10", 3);
    expect(post.media).toHaveLength(3);
    const res = await c!.post<{ post: Post }>(`/posts/${post.id}/consenso`, { approve: true, keep: [0, 2] });
    expect(res.status).toBe(200);
    const out = res.body.post;
    expect(out.awaiting).toBeNull();
    expect(out.media?.map((m) => m.url)).toEqual([`/api/files/${keys[0]}`, `/api/files/${keys[2]}`]);
    expect(out.imageUrl).toBe(`/api/files/${keys[0]}`);
    // la foto scartata non esiste più, le altre sì e le vede anche b
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM uploads WHERE key = ?").bind(keys[1]).first("n")).toBe(0);
    expect((await b!.raw(`/api/files/${keys[2]}`)).status).toBe(200);
    expect((await getPost(b!, post.id)).body.post.media).toHaveLength(2);
  });

  it("carosello: se si scarta la prima, la seconda diventa la copertina", async () => {
    const [a, c] = await circle(2);
    const { post, keys } = await postWithPhoto(a!, [c!], "10", 3);
    const out = (await c!.post<{ post: Post }>(`/posts/${post.id}/consenso`, { approve: true, keep: [1, 2] })).body.post;
    expect(out.imageUrl).toBe(`/api/files/${keys[1]}`);
    expect(out.media?.map((m) => m.url)).toEqual([`/api/files/${keys[1]}`, `/api/files/${keys[2]}`]);
  });

  it("carosello: nessuna foto tenuta vale come un no, tutte come un sì", async () => {
    const [a, c] = await circle(2);
    const none = await postWithPhoto(a!, [c!], "10", 2);
    const r1 = await c!.post<{ post: Post }>(`/posts/${none.post.id}/consenso`, { approve: true, keep: [] });
    expect(r1.body.post.media).toEqual([]);
    expect(await env.DB.prepare("SELECT status FROM post_media_consents WHERE post_id = ?").bind(none.post.id).first("status")).toBe("rejected");
    const all = await postWithPhoto(a!, [c!], "10", 2);
    const r2 = await c!.post<{ post: Post }>(`/posts/${all.post.id}/consenso`, { approve: true, keep: [1, 0] });
    expect(r2.body.post.media).toHaveLength(2);
    expect(await env.DB.prepare("SELECT kept_keys FROM post_media_consents WHERE post_id = ?").bind(all.post.id).first("kept_keys")).toBeNull();
  });

  it("carosello con più persone: esce solo quello che tengono tutte", async () => {
    const [a, c, d] = await circle(3);
    const { post, keys } = await postWithPhoto(a!, [c!, d!], "10", 3);
    const afterC = await c!.post<{ post: Post }>(`/posts/${post.id}/consenso`, { approve: true, keep: [0, 1] });
    // si vede cosa ho tenuto, e il post aspetta ancora d con tutte e tre le foto
    expect(afterC.body.post.awaiting?.mineKept).toEqual([0, 1]);
    expect(afterC.body.post.media).toHaveLength(3);
    const afterD = await d!.post<{ post: Post }>(`/posts/${post.id}/consenso`, { approve: true, keep: [1, 2] });
    expect(afterD.body.post.awaiting).toBeNull();
    expect(afterD.body.post.media?.map((m) => m.url)).toEqual([`/api/files/${keys[1]}`]);
  });

  it("carosello già uscito: si possono togliere solo alcune foto", async () => {
    const [a, b, c] = await circle(3);
    const { post, keys } = await postWithPhoto(a!, [c!], "10", 3);
    await decide(c!, post.id, true);
    const res = await c!.delete<{ post: Post }>(`/posts/${post.id}/media`, { remove: [1] });
    expect(res.status).toBe(200);
    expect(res.body.post.media?.map((m) => m.url)).toEqual([`/api/files/${keys[0]}`, `/api/files/${keys[2]}`]);
    expect((await b!.raw(`/api/files/${keys[1]}`)).status).not.toBe(200);
    // posizioni che non esistono: niente da togliere
    expect((await c!.delete(`/posts/${post.id}/media`, { remove: [7] })).status).toBe(409);
    // senza corpo vanno via tutte (come le app di prima)
    expect((await c!.delete<{ post: Post }>(`/posts/${post.id}/media`)).body.post.media).toEqual([]);
  });

  it("la notifica push chiede di approvare", () => {
    const content = pushContent({ type: "media_consent", post_id: "p1", actor_name: "Marco", target_name: null, others: 0 });
    expect(content.title).toContain("foto");
    expect(content.body).toContain("Marco");
    expect(content.url).toBe("/p/p1");
  });
});
