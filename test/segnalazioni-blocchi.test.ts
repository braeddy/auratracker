import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { AdminOverview, AdminReport, Comment, FriendUser, Post, UserProfile, UserPublic } from "../src/shared/types";
import { auraOf, Client, circle, createPost, newUser } from "./helpers";

// ADMIN_USERNAMES in vitest.config.ts: capo_prova è admin (un solo utente con quel nome per file).
const capoPromise = newUser("capo_prova");

describe("termini d'uso", () => {
  it("la registrazione salva quando sono stati accettati (le app vecchie possono non mandarlo)", async () => {
    const c = new Client("10.9.0.1");
    const res = await c.post<{ user: { id: string } }>("/auth/register", { username: "termini_si", displayName: "Sì", password: "password-sicura", acceptTerms: true });
    expect(res.status).toBe(201);
    expect(await env.DB.prepare("SELECT terms_accepted_at FROM users WHERE id = ?").bind(res.body.user.id).first("terms_accepted_at")).toBeTypeOf("number");
    const old = await new Client("10.9.0.2").post<{ user: { id: string } }>("/auth/register", { username: "termini_vecchia", displayName: "App vecchia", password: "password-sicura" });
    expect(old.status).toBe(201);
    expect(await env.DB.prepare("SELECT terms_accepted_at FROM users WHERE id = ?").bind(old.body.user.id).first("terms_accepted_at")).toBeNull();
  });
});

describe("bloccare", () => {
  it("toglie l'amicizia, nasconde post, commenti, ricerca e profilo; si può sbloccare", async () => {
    const [a, b, c] = await circle(3);
    const aboutC = await createPost(b!, c!.id, "10", { body: "Post di b su c" });
    expect((await a!.post(`/posts/${aboutC.id}/comments`, { body: "commento di a" })).status).toBe(201);

    expect((await a!.post(`/users/${b!.id}/block`)).status).toBe(200);
    // niente più amicizia
    const friendsA = (await a!.get<{ friends: UserPublic[] }>("/friends")).body.friends.map((u) => u.id);
    expect(friendsA).not.toContain(b!.id);
    // a non vede il post scritto da b (anche se è amica di c); il post resta per gli altri
    expect((await a!.get(`/posts/${aboutC.id}`)).status).toBe(404);
    expect((await c!.get(`/posts/${aboutC.id}`)).status).toBe(200);
    // b non vede il commento di a; c sì
    const commentsB = (await b!.get<{ comments: Comment[] }>(`/posts/${aboutC.id}/comments`)).body.comments.map((x) => x.body);
    expect(commentsB).not.toContain("commento di a");
    expect((await c!.get<{ comments: Comment[] }>(`/posts/${aboutC.id}/comments`)).body.comments.map((x) => x.body)).toContain("commento di a");
    // b non trova a nella ricerca e il suo profilo per lui non esiste; a vede b privato con «sbloccato da me»
    expect((await b!.get<{ users: FriendUser[] }>(`/users/search?q=${a!.username}`)).body.users).toHaveLength(0);
    expect((await b!.get(`/users/${a!.id}/profile`)).status).toBe(404);
    const profB = (await a!.get<UserProfile>(`/users/${b!.id}/profile`)).body;
    expect(profB.isPrivate).toBe(true);
    expect(profB.blockedByMe).toBe(true);
    // niente richieste d'amicizia in nessun verso
    expect((await b!.post(`/friends/${a!.id}`)).status).toBe(404);
    expect((await a!.post(`/friends/${b!.id}`)).status).toBe(409);
    // elenco dei bloccati
    expect((await a!.get<{ users: UserPublic[] }>("/users/blocked")).body.users.map((u) => u.id)).toEqual([b!.id]);

    // sbloccare: di nuovo sconosciuti, l'amicizia va richiesta
    expect((await a!.delete(`/users/${b!.id}/block`)).status).toBe(200);
    expect((await b!.get(`/users/${a!.id}/profile`)).status).toBe(200);
    expect((await a!.get(`/posts/${aboutC.id}`)).status).toBe(200);
    expect((await b!.post(`/friends/${a!.id}`)).status).toBe(200);
  });

  it("un post su di te lo vedi anche se l'ha scritto chi hai bloccato", async () => {
    const [a, b] = await circle(2);
    const aboutA = await createPost(b!, a!.id, "5", { body: "su a" });
    await a!.post(`/users/${b!.id}/block`);
    expect((await a!.get(`/posts/${aboutA.id}`)).status).toBe(200);
  });

  it("non si blocca sé stessi", async () => {
    const a = await newUser();
    expect((await a.post(`/users/${a.id}/block`)).status).toBe(400);
  });
});

describe("segnalazioni", () => {
  it("si segnalano post, commenti e persone; una sola aperta per contenuto e persona", async () => {
    const [a, b, c] = await circle(3);
    const post = await createPost(b!, c!.id, "10", { body: "Testo da segnalare" });
    const comment = (await b!.post<{ comment: Comment }>(`/posts/${post.id}/comments`, { body: "commento brutto" })).body.comment;

    expect((await a!.post("/reports", { kind: "post", targetId: post.id, reason: "bullismo", note: "non è giusto" })).status).toBe(201);
    expect((await a!.post("/reports", { kind: "post", targetId: post.id, reason: "bullismo" })).status).toBe(200); // già aperta
    expect((await a!.post("/reports", { kind: "comment", targetId: comment.id, reason: "offensivo" })).status).toBe(201);
    expect((await a!.post("/reports", { kind: "user", targetId: b!.id, reason: "spam" })).status).toBe(201);
    // motivi e contenuti che non vede: errore
    expect((await a!.post("/reports", { kind: "post", targetId: post.id, reason: "inventato" })).status).toBe(400);
    expect((await (await newUser()).post("/reports", { kind: "post", targetId: post.id, reason: "spam" })).status).toBe(404);
    expect((await a!.post("/reports", { kind: "user", targetId: a!.id, reason: "spam" })).status).toBe(400);
    // non serve essere admin per segnalare, ma solo gli admin vedono l'elenco
    expect((await a!.get("/admin/reports")).status).toBe(404);
  });

  it("l'admin le vede e decide: togliere il post (l'aura torna com'era), il commento o ignorare", async () => {
    const capo = await capoPromise;
    await env.DB.prepare("DELETE FROM reports").run(); // le segnalazioni dei test di prima (stesso database nel file)
    const [a, b, c] = await circle(3);
    const post = await createPost(b!, c!.id, "300", { body: "Post brutto" });
    const comment = (await b!.post<{ comment: Comment }>(`/posts/${(await createPost(a!, c!.id, "1")).id}/comments`, { body: "insulto" })).body.comment;
    await a!.post("/reports", { kind: "post", targetId: post.id, reason: "bullismo" });
    await c!.post("/reports", { kind: "post", targetId: post.id, reason: "offensivo" });
    await a!.post("/reports", { kind: "comment", targetId: comment.id, reason: "offensivo" });
    await a!.post("/reports", { kind: "user", targetId: c!.id, reason: "spam" });

    const overview = (await capo.get<AdminOverview>("/admin/overview")).body;
    expect(overview.openReports).toBe(4);
    const open = (await capo.get<{ reports: AdminReport[] }>("/admin/reports")).body.reports;
    expect(open).toHaveLength(4);
    const postReport = open.find((r) => r.kind === "post")!;
    expect(postReport.snapshot).toContain("Post brutto");
    expect(postReport.sameTarget).toBe(2);
    expect(postReport.targetUser?.id).toBe(b!.id);
    expect(postReport.exists).toBe(true);
    expect(await auraOf(c!.id)).toBe("301");

    // togliere il post chiude anche l'altra segnalazione sullo stesso post e toglie l'aura che aveva portato
    expect((await capo.post(`/admin/reports/${postReport.id}`, { action: "remove" })).status).toBe(200);
    expect((await c!.get(`/posts/${post.id}`)).status).toBe(404);
    expect(await auraOf(c!.id)).toBe("1");
    const commentReport = open.find((r) => r.kind === "comment")!;
    expect((await capo.post(`/admin/reports/${commentReport.id}`, { action: "remove" })).status).toBe(200);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM feed_comments WHERE id = ?").bind(comment.id).first("n")).toBe(0);
    // una persona non si «toglie»: si ignora o si elimina l'account
    const userReport = open.find((r) => r.kind === "user")!;
    expect((await capo.post(`/admin/reports/${userReport.id}`, { action: "remove" })).status).toBe(400);
    expect((await capo.post(`/admin/reports/${userReport.id}`, { action: "dismiss" })).status).toBe(200);

    expect((await capo.get<{ reports: AdminReport[] }>("/admin/reports")).body.reports).toHaveLength(0);
    const closed = (await capo.get<{ reports: AdminReport[] }>("/admin/reports?stato=chiuse")).body.reports;
    expect(closed.map((r) => r.status).sort()).toEqual(["dismissed", "removed", "removed", "removed"]);
    expect(closed.find((r) => r.kind === "post")!.exists).toBe(false);
    expect(closed[0]!.resolvedBy).toBe("capo_prova");
  });

  it("eliminare l'account dalla segnalazione chiude tutte quelle sulla persona", async () => {
    const capo = await capoPromise;
    await env.DB.prepare("DELETE FROM reports").run(); // le segnalazioni dei test di prima (stesso database nel file)
    const [a, b] = await circle(2);
    const p: Post = await createPost(b!, a!.id, "5", { body: "x" });
    await a!.post("/reports", { kind: "post", targetId: p.id, reason: "bullismo" });
    await a!.post("/reports", { kind: "user", targetId: b!.id, reason: "bullismo" });
    const [first] = (await capo.get<{ reports: AdminReport[] }>("/admin/reports")).body.reports.filter((r) => r.targetUser?.id === b!.id);
    expect((await capo.post(`/admin/reports/${first!.id}`, { action: "delete_account" })).status).toBe(200);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE id = ?").bind(b!.id).first("n")).toBe(0);
    expect((await capo.get<{ reports: AdminReport[] }>("/admin/reports")).body.reports.filter((r) => r.status === "open")).toHaveLength(0);
  });
});
