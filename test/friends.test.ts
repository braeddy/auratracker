import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPush } from "../src/worker/services/push";
import type { AppNotification, FriendsOverview, FriendUser, Page, Post } from "../src/shared/types";
import { approveMedia, befriend, circle, createPost, newUser, type User } from "./helpers";

const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
  (ch) => ch.charCodeAt(0),
);

describe("amicizie", () => {
  it("ricerca, richiesta, accettazione e rimozione", async () => {
    const a = await newUser();
    const b = await newUser();
    const found = (await a.get<{ users: FriendUser[] }>(`/users/search?q=${b.username.slice(0, 8)}`)).body.users;
    expect(found.find((f) => f.user.id === b.id)?.status).toBe("none");
    expect(found.some((f) => f.user.id === a.id)).toBe(false); // mai sé stessi
    expect((await a.get<{ users: FriendUser[] }>("/users/search?q=x")).body.users).toEqual([]); // troppo corta

    expect((await a.post<{ status: string }>(`/friends/${b.id}`)).body.status).toBe("outgoing");
    expect((await b.get<FriendsOverview>("/friends")).body.incoming.map((u) => u.id)).toEqual([a.id]);
    expect((await b.get<{ users: FriendUser[] }>(`/users/search?q=${a.username.slice(0, 8)}`)).body.users.find((f) => f.user.id === a.id)?.status).toBe("incoming");

    expect((await b.post<{ status: string }>(`/friends/${a.id}`)).body.status).toBe("friends"); // accetta
    expect((await a.get<FriendsOverview>("/friends")).body.friends.map((u) => u.id)).toEqual([b.id]);

    expect((await a.delete(`/friends/${b.id}`)).status).toBe(200);
    expect((await b.get<FriendsOverview>("/friends")).body.friends).toEqual([]);
    expect((await a.post(`/friends/${a.id}`)).status).toBe(400);
  });

  it("la ricerca non si fa ingannare da % e _", async () => {
    const a = await newUser();
    expect((await a.get<{ users: FriendUser[] }>("/users/search?q=%25%25")).body.users).toEqual([]);
  });

  it("vedo i post sui miei amici e le loro foto; gli amici degli amici no", async () => {
    const [x, y, z] = (await circle(3)) as [User, User, User];
    const me = await newUser();
    const fof = await newUser(); // amico mio, non di x/y/z
    await befriend(me, fof);

    const key = (await x.upload("/uploads", PNG)).body.key!;
    const open = await createPost(x, z.id, "777", { body: "aperto", imageKey: key });
    await approveMedia(open, z);
    const second = await createPost(x, z.id, "100", { body: "secondo" });
    await y.put(`/posts/${second.id}/aura`, { value: "300" });
    await createPost(x, y.id, "1", { body: "non su un mio amico" });
    await befriend(me, z); // divento amico di z DOPO la pubblicazione

    const feed = (await me.get<Page<Post>>("/feed")).body;
    expect(feed.items.map((p) => p.body).sort()).toEqual(["aperto", "secondo"]);
    const o = feed.items.find((p) => p.id === open.id)!;
    expect([o.auraTotal, o.myAura, o.canGive]).toEqual(["777", null, true]); // tutto visibile; sono amico di z, posso dare
    expect(feed.items.find((p) => p.id === second.id)!.auraTotal).toBe("400");

    const res = await me.raw(o.imageUrl!);
    expect(res.status).toBe(200);
    await res.body?.cancel();
    const r403 = await fof.raw(o.imageUrl!);
    expect(r403.status).toBe(403);
    await r403.body?.cancel();

    expect((await me.put(`/posts/${open.id}/aura`, { value: "1" })).status).toBe(200);
    expect((await me.get<{ votes: unknown[] }>(`/posts/${second.id}/aura`)).body.votes).toHaveLength(2);
    expect((await fof.get<Page<Post>>("/feed")).body.items).toEqual([]);

    // tolta l'amicizia, i post spariscono
    await me.delete(`/friends/${z.id}`);
    expect((await me.get<Page<Post>>("/feed")).body.items).toEqual([]);
    expect((await me.get(`/posts/${open.id}`)).status).toBe(404);
  });
});

afterEach(() => vi.restoreAllMocks());

describe("ricerca per nome o username", () => {
  const search = (u: { get: <T>(p: string) => Promise<{ body: T }> }, q: string) =>
    u.get<{ users: FriendUser[] }>(`/users/search?q=${encodeURIComponent(q)}`).then((r) => r.body.users.map((f) => f.user.id));

  it("trova per inizio dello username o di una parola del nome; con la @ solo lo username", async () => {
    const a = await newUser();
    const b = await newUser();
    await b.patch("/me", { displayName: "Zorro Misterioso" });
    expect(await search(a, "zorro")).toContain(b.id);
    expect(await search(a, "MISTER")).toContain(b.id); // parola dopo la prima, senza maiuscole
    expect(await search(a, "zorro mis")).toContain(b.id);
    expect(await search(a, "orro")).not.toContain(b.id); // a metà di una parola no
    expect(await search(a, "@zorro")).not.toContain(b.id); // con la @ solo lo username
    expect(await search(a, `@${b.username.slice(0, 6)}`)).toContain(b.id);
    // a metà dello username non trova
    expect(await search(a, b.username.slice(3, 9))).not.toContain(b.id);
  });

  it("prima chi ha lo username che inizia così, poi gli amici", async () => {
    const me = await newUser();
    const byName = await newUser();
    const friend = await newUser();
    const tag = Math.random().toString(36).slice(2, 7);
    const byUsername = await newUser(`${tag}_utente`);
    await byName.patch("/me", { displayName: `${tag} Rossi` });
    await friend.patch("/me", { displayName: `Anna ${tag}` });
    await befriend(me, friend);
    expect(await search(me, tag)).toEqual([byUsername.id, friend.id, byName.id]);
  });
});

describe("notifiche di amicizia", () => {
  it("richiesta e accettazione arrivano nelle notifiche; una richiesta annullata sparisce", async () => {
    const a = await newUser();
    const b = await newUser();
    await a.post(`/friends/${b.id}`);
    let nb = (await b.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nb.map((n) => [n.type, n.actor?.id])).toEqual([["friend_request", a.id]]);
    expect((await b.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(1);

    await a.delete(`/friends/${b.id}`); // annullata
    expect((await b.get<Page<AppNotification>>("/notifications")).body.items).toEqual([]);

    await a.post(`/friends/${b.id}`);
    await b.post(`/friends/${a.id}`); // accetta
    nb = (await b.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nb).toEqual([]); // la richiesta accettata non resta
    const na = (await a.get<Page<AppNotification>>("/notifications")).body.items;
    expect(na.map((n) => [n.type, n.actor?.id])).toEqual([["friend_accepted", b.id]]);

    await a.post("/notifications/read", { ids: [na[0]!.id] });
    expect((await a.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(0);
  });

  it("parte la notifica push della richiesta, se l'utente la vuole", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const { kty, crv, x, y, d } = (await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey;
    const pushEnv = { ...env, VAPID_PRIVATE_KEY: JSON.stringify({ kty, crv, x, y, d }) } as Env;
    const browser = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    const p256dh = btoa(String.fromCharCode(...new Uint8Array((await crypto.subtle.exportKey("raw", browser.publicKey)) as ArrayBuffer)))
      .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

    const [a, b, c] = [await newUser(), await newUser(), await newUser()];
    for (const u of [b, c]) {
      await env.DB.prepare("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(`https://push.example.test/${u.id}`, u.id, p256dh, "q1w2e3r4t5y6u7i8o9p0aa", Date.now())
        .run();
    }
    await c.put("/me/settings", { push: { post_about_you: true, vote_needed: true, vote_closed: true, friends: false } });
    await flushPush(pushEnv); // svuota eventuali notifiche di altri test

    const calls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      calls.push(String(input instanceof Request ? input.url : input));
      return new Response(null, { status: 201 });
    });
    await a.post(`/friends/${b.id}`);
    await a.post(`/friends/${c.id}`); // c ha spento le push di amicizia
    expect(await flushPush(pushEnv)).toBe(1);
    expect(calls).toEqual([`https://push.example.test/${b.id}`]);
  });
});
