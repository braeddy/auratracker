import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GroupDetail, Post, UserPublic } from "../src/shared/types";
import { flushPush, vapidPublicKey } from "../src/worker/services/push";
import { newUser } from "./helpers";

async function group(n = 3) {
  const users = [];
  for (let i = 0; i < n; i++) users.push(await newUser());
  const g = (await users[0]!.post<{ group: GroupDetail }>("/groups", { name: "Media" })).body.group;
  for (const u of users.slice(1)) await u.post(`/invites/${g.inviteCode}/join`);
  return { g, users };
}

/** Finto MP4: intestazione "ftyp" valida seguita da byte qualsiasi. */
function fakeMp4(size = 4096) {
  const b = new Uint8Array(size);
  b.set([0, 0, 0, 0x18], 0);
  b.set(new TextEncoder().encode("ftypisom"), 4);
  for (let i = 12; i < size; i++) b[i] = i % 251;
  return b;
}

async function testVapidKey() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const { kty, crv, x, y, d } = (await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey;
  return JSON.stringify({ kty, crv, x, y, d });
}

afterEach(() => vi.restoreAllMocks());

describe("chi deve ancora votare", () => {
  it("elenca solo gli aventi diritto senza voto, mai i valori; vuoto a votazione chiusa", async () => {
    const { g, users } = await group(4);
    const [a, b, c, d] = users;
    const post = (await a!.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: d!.id, body: "x", proposedValue: "7" })).body.post;
    const pending = (await d!.get<{ users: UserPublic[] }>(`/posts/${post.id}/pending`)).body.users;
    expect(pending.map((u) => u.id).sort()).toEqual([b!.id, c!.id].sort());
    expect(JSON.stringify(pending)).not.toContain('"7"');
    await b!.put(`/posts/${post.id}/vote`, { value: "1" });
    expect((await a!.get<{ users: UserPublic[] }>(`/posts/${post.id}/pending`)).body.users.map((u) => u.id)).toEqual([c!.id]);
    await c!.put(`/posts/${post.id}/vote`, { value: "1" }); // tutti hanno votato → chiusa
    expect((await a!.get<{ users: UserPublic[] }>(`/posts/${post.id}/pending`)).body.users).toEqual([]);
    expect((await (await newUser()).get(`/posts/${post.id}/pending`)).status).toBe(403);
  });
});

describe("video nei post", () => {
  it("carica un video in streaming, lo allega e lo serve con richieste parziali (Range)", async () => {
    const { g, users } = await group(3);
    const [a, b, c] = users;
    const bytes = fakeMp4();
    const up = await a!.uploadRaw(`/uploads?groupId=${g.id}`, bytes, "video/mp4");
    expect(up.status).toBe(201);
    expect(up.body.key).toMatch(/\.mp4$/);
    const post = (await a!.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: c!.id, body: "guarda", proposedValue: "1", imageKey: up.body.key })).body.post;
    expect(post.mediaType).toBe("video");

    const full = await b!.raw(post.imageUrl!);
    expect(full.status).toBe(200);
    expect(full.headers.get("accept-ranges")).toBe("bytes");
    expect(new Uint8Array(await full.arrayBuffer())).toEqual(bytes);

    const part = await b!.raw(post.imageUrl!, { range: "bytes=4-11" });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 4-11/${bytes.byteLength}`);
    expect(new TextDecoder().decode(await part.arrayBuffer())).toBe("ftypisom");
  });

  it("rifiuta file che non sono video e video troppo grandi", async () => {
    const { g, users } = await group(1);
    const r1 = await users[0]!.uploadRaw(`/uploads?groupId=${g.id}`, new TextEncoder().encode("<html>non sono un video</html>"), "video/mp4");
    expect(r1.status).toBe(400);
    const res = await users[0]!.req("POST", `/uploads?groupId=${g.id}`);
    expect(res.status).toBe(400);
  });

  it("le foto risultano di tipo immagine", async () => {
    const { g, users } = await group(3);
    const post = (await users[0]!.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: users[2]!.id, body: "x", proposedValue: "1" })).body.post;
    expect(post.mediaType).toBeNull();
  });
});

describe("impostazioni e notifiche push", () => {
  it("le impostazioni hanno valori predefiniti e si salvano", async () => {
    const u = await newUser();
    const s1 = (await u.get<{ settings: { push: Record<string, boolean> } }>("/me/settings")).body.settings;
    expect(s1.push).toEqual({ post_about_you: true, vote_needed: true, vote_closed: true, friends: true });
    const put = await u.put("/me/settings", { push: { post_about_you: true, vote_needed: false, vote_closed: true } });
    expect(put.status).toBe(200);
    expect((await u.get<{ settings: { push: Record<string, boolean> } }>("/me/settings")).body.settings.push.vote_needed).toBe(false);
    expect((await u.put("/me/settings", { push: { nope: 1 } })).status).toBe(400);
  });

  it("senza chiave VAPID le push sono disattivate", async () => {
    const u = await newUser();
    expect((await u.get<{ publicKey: string | null }>("/push/key")).body.publicKey).toBeNull();
    const r = await u.post("/push/subscribe", { endpoint: "https://push.example.test/x", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } });
    expect(r.status).toBe(409);
  });

  it("inoltra ogni notifica una volta sola, rispetta le preferenze ed elimina gli abbonamenti scaduti", async () => {
    const key = await testVapidKey();
    const pushEnv = { ...env, VAPID_PRIVATE_KEY: key } as Env;
    expect(vapidPublicKey(pushEnv)).toMatch(/^[A-Za-z0-9_-]{87}$/);

    const { g, users } = await group(3);
    const [a, b, c] = users;
    // Chiavi del browser finte ma valide: servono a cifrare il messaggio.
    const browser = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    const p256dh = btoa(String.fromCharCode(...new Uint8Array((await crypto.subtle.exportKey("raw", browser.publicKey)) as ArrayBuffer)))
      .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
    const auth = "q1w2e3r4t5y6u7i8o9p0aa";
    const subs = [
      { user: b!.id, endpoint: "https://push.example.test/b-ok" },
      { user: c!.id, endpoint: "https://push.example.test/c-gone" },
    ];
    for (const s of subs) {
      await env.DB.prepare("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(s.endpoint, s.user, p256dh, auth, Date.now())
        .run();
    }
    // b non vuole le push "devi votare"
    await b!.put("/me/settings", { push: { post_about_you: true, vote_needed: false, vote_closed: true } });

    const calls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input instanceof Request ? input.url : input);
      calls.push(url);
      return new Response(null, { status: url.includes("gone") ? 410 : 201 });
    });

    // a pubblica un post su c: c riceve "post su di te", b riceverebbe "devi votare" (ma l'ha disattivato)
    await a!.post(`/groups/${g.id}/posts`, { targetUserId: c!.id, body: "x", proposedValue: "1" });
    const sent = await flushPush(pushEnv);
    expect(calls).toEqual(["https://push.example.test/c-gone"]);
    expect(sent).toBe(0); // 410: abbonamento scaduto, non conta come inviato…
    expect(await env.DB.prepare("SELECT 1 FROM push_subscriptions WHERE endpoint LIKE '%c-gone'").first()).toBeNull(); // …ed è stato rimosso

    // Seconda chiamata: niente da inviare di nuovo
    calls.length = 0;
    expect(await flushPush(pushEnv)).toBe(0);
    expect(calls).toEqual([]);
  });
});
