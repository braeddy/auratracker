import { describe, expect, it } from "vitest";
import type { AdminUserInfo, Post, UserProfile, UserPublic } from "../src/shared/types";
import { circle, createPost, newUser } from "./helpers";

// Badge «verificato» e admin aggiunti dalla dashboard (dalla 2.29.0).
// ADMIN_USERNAMES in vitest.config.ts: "capo_prova=@Capo_TG, @Vice_Prova, terzo_prova = terzo_tg"

type Err = { error: { code: string; message: string } };

// il database è uno per file: l'admin fisso si registra una volta sola
let capoP: ReturnType<typeof newUser> | undefined;
const getCapo = () => (capoP ??= newUser("capo_prova"));

describe("badge verificato", () => {
  it("lo dà un admin e compare ovunque ci sia il nome", async () => {
    const capo = await getCapo();
    const [a, b] = await circle(2);
    const post = await createPost(a!, b!.id, "10");

    // prima: niente spunta
    expect((await b!.get<{ post: Post }>(`/posts/${post.id}`)).body.post.author.verified).toBeUndefined();

    const res = await capo.post(`/admin/users/${a!.username.toUpperCase()}/verified`, { value: true });
    expect(res.status).toBe(200);

    expect((await b!.get<{ post: Post }>(`/posts/${post.id}`)).body.post.author.verified).toBe(true);
    expect((await a!.get<{ user: UserPublic }>("/me")).body.user.verified).toBe(true);
    expect((await b!.get<UserProfile>(`/users/${a!.id}/profile`)).body.user.verified).toBe(true);
    // chi non è verificato non ha il campo
    expect((await a!.get<UserProfile>(`/users/${b!.id}/profile`)).body.user.verified).toBeUndefined();
    expect((await capo.get<{ user: AdminUserInfo }>(`/admin/users/${a!.username}`)).body.user.verified).toBe(true);

    // e si toglie
    await capo.post(`/admin/users/${a!.username}/verified`, { value: false });
    expect((await b!.get<{ post: Post }>(`/posts/${post.id}`)).body.post.author.verified).toBeUndefined();
  });

  it("chi non è admin non lo può dare (404); utente inesistente → 404; valore non booleano → 400", async () => {
    const capo = await getCapo();
    const someone = await newUser();
    expect((await someone.post(`/admin/users/${someone.username}/verified`, { value: true })).status).toBe(404);
    expect((await capo.post("/admin/users/nessuno_qui/verified", { value: true })).status).toBe(404);
    expect((await capo.post(`/admin/users/${someone.username}/verified`, { value: "sì" })).status).toBe(400);
  });
});

describe("admin aggiunti dalla dashboard", () => {
  it("entra nella dashboard, ha il badge nel profilo e può essere tolto", async () => {
    const capo = await getCapo();
    const nuovo = await newUser();
    const other = await newUser();
    expect((await nuovo.get("/admin/access")).status).toBe(404);
    expect((await other.get<UserProfile>(`/users/${nuovo.id}/profile`)).body.admin).toBeUndefined();

    expect((await capo.post(`/admin/users/${nuovo.username}/admin`, { value: true })).status).toBe(200);
    expect((await nuovo.get("/admin/access")).body).toEqual({ admin: true });
    expect((await capo.get<{ user: AdminUserInfo }>(`/admin/users/${nuovo.username}`)).body.user.admin).toBe("added");
    // il badge admin sta solo nel profilo, non nel nome
    const profile = (await other.get<UserProfile>(`/users/${nuovo.id}/profile`)).body;
    expect(profile.admin).toBe(true);
    expect(profile.user.verified).toBeUndefined();

    // l'admin aggiunto può aggiungerne altri
    expect((await nuovo.post(`/admin/users/${other.username}/admin`, { value: true })).status).toBe(200);
    expect((await other.get("/admin/access")).status).toBe(200);

    // non può togliersi da solo, ma un altro admin sì
    const self = await nuovo.post<Err>(`/admin/users/${nuovo.username}/admin`, { value: false });
    expect(self.status).toBe(400);
    expect(self.body.error.message).toContain("da solo");
    expect((await capo.post(`/admin/users/${nuovo.username}/admin`, { value: false })).status).toBe(200);
    expect((await nuovo.get("/admin/access")).status).toBe(404);
    expect((await other.get<UserProfile>(`/users/${nuovo.id}/profile`)).body.admin).toBeUndefined();
  });

  it("gli admin fissi hanno il badge e non si tolgono dalla dashboard", async () => {
    const capo = await getCapo();
    const vice = await newUser("Vice_Prova");
    const someone = await newUser();
    expect((await someone.get<UserProfile>(`/users/${vice.id}/profile`)).body.admin).toBe(true);
    expect((await capo.get<{ user: AdminUserInfo }>(`/admin/users/${vice.username}`)).body.user.admin).toBe("fixed");
    expect((await capo.get<{ user: AdminUserInfo }>(`/admin/users/${someone.username}`)).body.user.admin).toBeNull();
    const res = await capo.post<Err>(`/admin/users/${vice.username}/admin`, { value: false });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain("admin fisso");
  });
});
