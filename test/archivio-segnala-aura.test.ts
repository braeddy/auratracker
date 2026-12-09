import { describe, expect, it } from "vitest";
import type { AdminReport, Post, UserProfile } from "../src/shared/types";
import { auraOf, circle, createPost, newUser } from "./helpers";

// ADMIN_USERNAMES in vitest.config.ts: capo_prova è admin (un solo utente con quel nome per file).
const capoPromise = newUser("capo_prova");

describe("archiviare un post (dalla 2.19.0)", () => {
  it("lo vede solo l'autore, l'aura resta, nessuno può dare aura; si può rimettere nel profilo", async () => {
    const [a, b, c] = await circle(3);
    const post = await createPost(a!, c!.id, "40");
    expect((await b!.put(`/posts/${post.id}/aura`, { value: "10" })).status).toBe(200);
    expect(await auraOf(c!.id)).toBe("50");

    // solo l'autore può archiviare
    expect((await b!.put(`/posts/${post.id}/archivio`, { archived: true })).status).toBe(403);
    const archived = await a!.put<{ post: Post }>(`/posts/${post.id}/archivio`, { archived: true });
    expect(archived.status).toBe(200);
    expect(archived.body.post.hidden).toBe(true);
    expect(archived.body.post.canGive).toBe(false);

    // gli altri non lo vedono più, nemmeno la persona del post
    expect((await b!.get(`/posts/${post.id}`)).status).toBe(404);
    expect((await c!.get(`/posts/${post.id}`)).status).toBe(404);
    const feedB = (await b!.get<{ items: Post[] }>("/feed")).body.items.map((p) => p.id);
    expect(feedB).not.toContain(post.id);
    expect((await b!.get<UserProfile>(`/users/${c!.id}/profile`)).body.postsAboutCount).toBe(0);

    // l'autore lo trova negli archiviati e non nel feed normale
    expect((await a!.get<{ items: Post[] }>("/feed")).body.items.map((p) => p.id)).not.toContain(post.id);
    expect((await a!.get<{ items: Post[] }>("/feed?archiviati=1")).body.items.map((p) => p.id)).toEqual([post.id]);
    expect((await b!.get<{ items: Post[] }>("/feed?archiviati=1")).body.items).toHaveLength(0);
    expect((await a!.get(`/posts/${post.id}`)).status).toBe(200);

    // l'aura resta, ma non si può cambiare
    expect(await auraOf(c!.id)).toBe("50");
    expect((await a!.put(`/posts/${post.id}/aura`, { value: "100" })).status).toBe(409);
    expect((await b!.put(`/posts/${post.id}/aura`, { value: "100" })).status).toBe(404);

    // rimesso nel profilo: torna come prima
    const back = await a!.put<{ post: Post }>(`/posts/${post.id}/archivio`, { archived: false });
    expect(back.body.post.hidden).toBe(false);
    expect((await b!.get(`/posts/${post.id}`)).status).toBe(200);
    expect((await b!.put(`/posts/${post.id}/aura`, { value: "20" })).status).toBe(200);
    expect(await auraOf(c!.id)).toBe("60");
  });
});

describe("segnalare l'aura data da qualcuno (dalla 2.19.0)", () => {
  it("si segnala, l'admin la toglie e la segnalazione si chiude", async () => {
    const capo = await capoPromise;
    const [a, b, c] = await circle(3);
    const post = await createPost(a!, c!.id, "10");
    await b!.put(`/posts/${post.id}/aura`, { value: "-1000" });
    expect(await auraOf(c!.id)).toBe("-990");

    // controlli
    expect((await c!.post("/reports", { kind: "vote", targetId: b!.id, reason: "dispetto" })).status).toBe(400); // manca il post
    expect((await c!.post("/reports", { kind: "vote", targetId: b!.id, postId: post.id, reason: "offensivo" })).status).toBe(400); // motivo da contenuti
    expect((await b!.post("/reports", { kind: "vote", targetId: b!.id, postId: post.id, reason: "dispetto" })).status).toBe(400); // la propria
    expect((await c!.post("/reports", { kind: "vote", targetId: c!.id, postId: post.id, reason: "dispetto" })).status).toBe(400); // chi non ha dato aura (se stesso)
    expect((await (await newUser()).post("/reports", { kind: "vote", targetId: b!.id, postId: post.id, reason: "dispetto" })).status).toBe(404);
    expect((await a!.post("/reports", { kind: "post", targetId: post.id, reason: "dispetto" })).status).toBe(400); // motivo solo per l'aura

    // segnalazione vera, poi doppione
    expect((await c!.post("/reports", { kind: "vote", targetId: b!.id, postId: post.id, reason: "dispetto", note: "ce l'ha con me" })).status).toBe(201);
    expect((await c!.post("/reports", { kind: "vote", targetId: b!.id, postId: post.id, reason: "dispetto" })).status).toBe(200);
    expect((await a!.post("/reports", { kind: "vote", targetId: b!.id, postId: post.id, reason: "esagerata" })).status).toBe(201);

    const open = (await capo.get<{ reports: AdminReport[] }>("/admin/reports")).body.reports.filter((r) => r.kind === "vote");
    expect(open).toHaveLength(2);
    expect(open[0]!.exists).toBe(true);
    expect(open[0]!.snapshot).toContain("aura sul post");

    // togliere l'aura: la persona del post la recupera, le segnalazioni uguali si chiudono
    expect((await capo.post(`/admin/reports/${open[0]!.id}`, { action: "remove" })).status).toBe(200);
    expect(await auraOf(c!.id)).toBe("10");
    expect((await capo.get<{ reports: AdminReport[] }>("/admin/reports")).body.reports.filter((r) => r.kind === "vote")).toHaveLength(0);
    // l'aura non c'è più: non si può segnalare di nuovo
    expect((await c!.post("/reports", { kind: "vote", targetId: b!.id, postId: post.id, reason: "dispetto" })).status).toBe(404);
  });
});
