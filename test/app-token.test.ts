import { SELF } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "../src/worker/lib/crypto";
import { Client, newUser } from "./helpers";

// Accesso dell'app mobile (dalla 2.13.0): token nella risposta e Authorization: Bearer, senza Origin.

const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
  (ch) => ch.charCodeAt(0),
);

let n = 0;
/** Come fa l'app: niente Origin, niente cookie. */
function appFetch(path: string, init: { method?: string; token?: string; json?: unknown; body?: BodyInit; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { "cf-connecting-ip": `10.9.${++n % 250}.1`, "x-aura-client": "app", ...init.headers };
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  let body = init.body;
  if (init.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(init.json);
  }
  return SELF.fetch(`https://aura.test/api${path}`, { method: init.method ?? "GET", headers, body });
}

async function appRegister(username: string) {
  const res = await appFetch("/auth/register", { method: "POST", json: { username, displayName: username, password: "password-sicura" } });
  expect(res.status).toBe(201);
  expect(res.headers.get("set-cookie")).toBeNull();
  const body = (await res.json()) as { user: { id: string; username: string }; token: string };
  expect(body.token).toMatch(/^[0-9a-f]{64}$/);
  return body;
}

describe("accesso dall'app mobile", () => {
  it("registrazione e login restituiscono il token, senza cookie", async () => {
    const reg = await appRegister("app_reg");
    expect(reg.user.username).toBe("app_reg");

    const login = await appFetch("/auth/login", { method: "POST", json: { username: "app_reg", password: "password-sicura" } });
    expect(login.status).toBe(200);
    expect(login.headers.get("set-cookie")).toBeNull();
    const body = (await login.json()) as { token: string; user: { id: string } };
    expect(body.token).toMatch(/^[0-9a-f]{64}$/);
    expect(body.token).not.toBe(reg.token);
    expect(body.user.id).toBe(reg.user.id);
    // Nel database solo l'hash.
    const row = await env.DB.prepare("SELECT user_id FROM sessions WHERE id = ?").bind(await sha256Hex(body.token)).first<{ user_id: string }>();
    expect(row?.user_id).toBe(reg.user.id);
    expect(await env.DB.prepare("SELECT 1 FROM sessions WHERE id = ?").bind(body.token).first()).toBeNull();
  });

  it("Bearer valido apre la sessione; non valido, malformato o scaduto → 401", async () => {
    const { token, user } = await appRegister("app_bearer");
    const me = await appFetch("/me", { token });
    expect(me.status).toBe(200);
    expect(((await me.json()) as { user: { id: string } }).user.id).toBe(user.id);

    expect((await appFetch("/me", { token: "f".repeat(64) })).status).toBe(401);
    expect((await appFetch("/me", { token: "non-esadecimale" })).status).toBe(401);
    expect((await appFetch("/me", { headers: { authorization: "Basic abc" } })).status).toBe(401);

    await env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE id = ?").bind(Date.now() - 1, await sha256Hex(token)).run();
    expect((await appFetch("/me", { token })).status).toBe(401);
  });

  it("con l'header Authorization il cookie non conta", async () => {
    const web = await newUser();
    const res = await SELF.fetch("https://aura.test/api/me", { headers: { cookie: web.cookie, authorization: `Bearer ${"0".repeat(64)}` } });
    expect(res.status).toBe(401);
  });

  it("rinnovo della scadenza col Bearer: nel database, senza cookie", async () => {
    const { token } = await appRegister("app_rinnovo");
    const id = await sha256Hex(token);
    const soon = Date.now() + 24 * 60 * 60 * 1000;
    await env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE id = ?").bind(soon, id).run();
    const res = await appFetch("/me", { token });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toBeNull();
    const row = await env.DB.prepare("SELECT expires_at FROM sessions WHERE id = ?").bind(id).first<{ expires_at: number }>();
    expect(row!.expires_at).toBeGreaterThan(soon);
  });

  it("logout col Bearer cancella la sessione (anche senza corpo né Origin)", async () => {
    const { token } = await appRegister("app_logout");
    const res = await appFetch("/auth/logout", { method: "POST", token });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect((await appFetch("/me", { token })).status).toBe(401);
  });

  it("caricamento di una foto in multipart col Bearer, senza Origin", async () => {
    const { token } = await appRegister("app_upload");
    const form = new FormData();
    form.append("file", new File([PNG], "foto.png", { type: "image/png" }));
    const res = await appFetch("/uploads", { method: "POST", token, body: form });
    expect(res.status).toBe(201);
    const { key } = (await res.json()) as { key: string };
    const file = await appFetch(`/files/${key}`, { token });
    expect(file.status).toBe(200);
  });

  it("scritture in JSON col Bearer (nuovo post su di sé)", async () => {
    const { token } = await appRegister("app_post");
    const me = (await (await appFetch("/me", { token })).json()) as { user: { id: string } };
    const res = await appFetch("/posts", { method: "POST", token, json: { targetUserIds: [me.user.id], body: "Dall'app", proposedValue: "10" } });
    expect(res.status).toBe(201);
  });
});

describe("PWA invariata", () => {
  it("senza X-Aura-Client il login mette il cookie e non restituisce il token", async () => {
    await appRegister("pwa_uguale");
    const c = new Client();
    const res = await c.post<{ user: { username: string }; token?: string }>("/auth/login", { username: "pwa_uguale", password: "password-sicura" });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeUndefined();
    expect(res.headers.get("set-cookie")).toMatch(/aura_session=[0-9a-f]{64}.*HttpOnly/i);
    expect((await c.get("/me")).status).toBe(200);
  });

  it("col cookie e senza Origin un caricamento in multipart resta bloccato dal CSRF", async () => {
    const web = await newUser();
    const form = new FormData();
    form.append("file", new File([PNG], "foto.png", { type: "image/png" }));
    const res = await SELF.fetch("https://aura.test/api/uploads", { method: "POST", headers: { cookie: web.cookie }, body: form });
    expect(res.status).toBe(403);
  });

  it("col cookie e un'origine estranea resta bloccato anche se c'è un header Authorization non Bearer", async () => {
    const web = await newUser();
    const res = await SELF.fetch("https://aura.test/api/auth/logout", {
      method: "POST",
      headers: { cookie: web.cookie, origin: "https://sito-malevolo.example", authorization: "Basic abc", "content-type": "application/x-www-form-urlencoded" },
      body: "a=1",
    });
    expect(res.status).toBe(403);
  });
});
