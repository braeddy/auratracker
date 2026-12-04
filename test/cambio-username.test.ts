import { describe, expect, it } from "vitest";
import type { UserPublic } from "../src/shared/types";
import { Client, befriend, newUser } from "./helpers";

const PASSWORD = "password-sicura";
const nuovo = () => `nuovo_${Math.random().toString(36).slice(2, 8)}`;

describe("cambio username", () => {
  it("controlla se lo username è libero mentre si scrive", async () => {
    const a = await newUser();
    const b = await newUser();
    const check = async (u: string) => (await a.get<{ available: boolean; error?: string }>(`/me/username-available?u=${encodeURIComponent(u)}`)).body;

    expect(await check(nuovo())).toEqual({ available: true });
    expect(await check(b.username)).toEqual({ available: false, error: "Questo username è già in uso." });
    // maiuscole indifferenti, come al login
    expect((await check(b.username.toUpperCase())).available).toBe(false);
    expect(await check(a.username)).toEqual({ available: false, error: "È già il tuo username." });
    expect((await check("ab")).available).toBe(false);
    expect((await check("con spazi")).available).toBe(false);
  });

  it("cambia lo username solo con la password giusta; amici e accesso restano", async () => {
    const a = await newUser();
    const b = await newUser();
    await befriend(a, b);
    const target = nuovo();

    const wrong = await a.post("/me/username", { username: target, password: "sbagliata" });
    expect(wrong.status).toBe(403);
    expect((await a.get<{ user: UserPublic }>("/me")).body.user.username).toBe(a.username);

    const taken = await a.post("/me/username", { username: b.username, password: PASSWORD });
    expect(taken.status).toBe(409);

    const ok = await a.post<{ user: UserPublic }>("/me/username", { username: target, password: PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.body.user.username).toBe(target);
    expect((await a.get<{ user: UserPublic }>("/me")).body.user.username).toBe(target);
    // l'amicizia è legata all'id, non allo username
    expect((await b.get<{ friends: UserPublic[] }>("/friends")).body.friends.map((u) => u.username)).toContain(target);

    // si entra con quello nuovo, non più con quello vecchio
    const c1 = new Client();
    expect((await c1.post("/auth/login", { username: a.username, password: PASSWORD })).status).toBe(401);
    expect((await c1.post("/auth/login", { username: target, password: PASSWORD })).status).toBe(200);

    // quello vecchio torna libero
    expect((await b.get<{ available: boolean }>(`/me/username-available?u=${a.username}`)).body.available).toBe(true);
  });

  it("si può cambiare solo una maiuscola del proprio username", async () => {
    const a = await newUser();
    const res = await a.post<{ user: UserPublic }>("/me/username", { username: a.username.toUpperCase(), password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe(a.username.toUpperCase());
  });

  it("dopo 10 tentativi in un'ora si ferma", async () => {
    const a = await newUser();
    for (let i = 0; i < 10; i++) expect((await a.post("/me/username", { username: nuovo(), password: "sbagliata" })).status).toBe(403);
    expect((await a.post("/me/username", { username: nuovo(), password: PASSWORD })).status).toBe(429);
  });
});
