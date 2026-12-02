import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { Client, newUser } from "./helpers";

describe("autenticazione", () => {
  it("registrazione, /me, logout", async () => {
    const c = new Client();
    const reg = await c.post<{ user: { username: string } }>("/auth/register", {
      username: "giulia",
      displayName: "Giulia",
      password: "password-sicura",
    });
    expect(reg.status).toBe(201);
    const cookie = reg.headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const me = await c.get<{ user: { displayName: string } }>("/me");
    expect(me.status).toBe(200);
    expect(me.body.user.displayName).toBe("Giulia");

    await c.post("/auth/logout");
    expect((await c.get("/me")).status).toBe(401);
  });

  it("salva la password con PBKDF2 (100.000 iterazioni, salt per utente) e il token solo come hash", async () => {
    const a = await newUser();
    const b = await newUser();
    const rows = await env.DB.prepare("SELECT password_hash, password_salt, password_iterations FROM users WHERE id IN (?, ?)")
      .bind(a.id, b.id)
      .all<{ password_hash: string; password_salt: string; password_iterations: number }>();
    expect(rows.results).toHaveLength(2);
    for (const r of rows.results) expect(r.password_iterations).toBeGreaterThanOrEqual(100_000);
    expect(rows.results[0]!.password_salt).not.toBe(rows.results[1]!.password_salt);
    const token = a.cookie.split("=")[1]!;
    const stored = await env.DB.prepare("SELECT id FROM sessions WHERE user_id = ?").bind(a.id).first<{ id: string }>();
    expect(stored!.id).not.toBe(token);
  });

  it("rifiuta username duplicati (senza distinguere maiuscole) con messaggio in italiano", async () => {
    await newUser("marco");
    const res = await new Client().post<{ error: { code: string; message: string } }>("/auth/register", {
      username: "MARCO",
      displayName: "Marco 2",
      password: "password-sicura",
    });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe("Questo username è già in uso.");
  });

  it("valida l'input", async () => {
    const res = await new Client().post<{ error: { code: string; fields: Record<string, string> } }>("/auth/register", {
      username: "a b",
      displayName: "",
      password: "corta",
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION");
    expect(Object.keys(res.body.error.fields).sort()).toEqual(["displayName", "password", "username"]);
  });

  it("login corretto e sbagliato", async () => {
    await newUser("sara");
    const c = new Client("10.9.9.9");
    expect((await c.post("/auth/login", { username: "sara", password: "sbagliata" })).status).toBe(401);
    expect((await c.post("/auth/login", { username: "Sara", password: "password-sicura" })).status).toBe(200);
    expect((await c.get("/me")).status).toBe(200);
  });

  it("blocca il login dopo 5 tentativi falliti sullo stesso username", async () => {
    await newUser("paolo");
    const c = new Client("10.8.8.8");
    for (let i = 0; i < 5; i++) {
      expect((await c.post("/auth/login", { username: "paolo", password: "sbagliata" })).status).toBe(401);
    }
    const blocked = await c.post<{ error: { code: string } }>("/auth/login", { username: "paolo", password: "password-sicura" });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
  });

  it("le API protette richiedono la sessione", async () => {
    const res = await new Client().get<{ error: { message: string } }>("/me");
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe("Devi accedere per continuare.");
  });

  it("cambio del nome visualizzato", async () => {
    const u = await newUser();
    const res = await u.patch<{ user: { displayName: string } }>("/me", { displayName: "Nuovo Nome" });
    expect(res.body.user.displayName).toBe("Nuovo Nome");
    expect(((await u.get("/me")).body as { user: { displayName: string } }).user.displayName).toBe("Nuovo Nome");
  });
});

describe("CSRF", () => {
  it("blocca le richieste di scrittura da un'altra origine con 403 e messaggio in italiano", async () => {
    const { SELF } = await import("cloudflare:test");
    const res = await SELF.fetch("https://aura.test/api/auth/logout", {
      method: "POST",
      headers: { origin: "https://sito-malevolo.example", "content-type": "application/x-www-form-urlencoded" },
      body: "a=1",
    });
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: { message: string } }).error.message).toMatch(/origine/);
  });
});
