import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Client, newUser, type User } from "./helpers";

interface Sent {
  to: string[];
  subject: string;
  text: string;
}
let sent: Sent[] = [];
let resendStatus = 200;

beforeEach(() => {
  sent = [];
  resendStatus = 200;
  const real = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith("https://api.resend.com/")) return real(input, init);
    if (resendStatus === 200) sent.push(JSON.parse(String(init?.body)) as Sent);
    return Response.json({ id: "prova" }, { status: resendStatus });
  });
});
afterEach(() => vi.restoreAllMocks());

const PASSWORD = "password-sicura";
const tokenOf = (m: Sent) => /#([0-9a-f]{64})/.exec(m.text)![1]!;
const mailTo = (address: string) => vi.waitFor(() => {
  const m = sent.findLast((x) => x.to[0] === address);
  if (!m) throw new Error("email non ancora partita");
  return m;
});
const login = (username: string, password: string, ip = "10.9.9.9") => new Client(ip).post("/auth/login", { username, password });

async function withEmail(u: User, email: string) {
  expect((await u.post("/me/email", { email, password: PASSWORD })).status).toBe(200);
  const r = await new Client().post("/auth/confirm-email", { token: tokenOf(await mailTo(email.toLowerCase())) });
  expect(r.status).toBe(200);
}

describe("cambio password (dalla 2.35.0)", () => {
  it("vuole quella di adesso, chiude gli altri dispositivi e tiene questo", async () => {
    const u = await newUser();
    const other = new Client("10.8.0.1");
    await other.post("/auth/login", { username: u.username, password: PASSWORD });
    const wrong = await u.post<{ error: { fields: Record<string, string> } }>("/me/password", { currentPassword: "sbagliata", newPassword: "nuova-password" });
    expect(wrong.status).toBe(403);
    expect(wrong.body.error.fields.currentPassword).toBeTruthy();
    expect((await u.post("/me/password", { currentPassword: PASSWORD, newPassword: "corta" })).status).toBe(400);
    expect((await other.get("/me")).status).toBe(200);
    expect((await u.post("/me/password", { currentPassword: PASSWORD, newPassword: "nuova-password" })).status).toBe(200);
    expect((await u.get("/me")).status).toBe(200);
    expect((await other.get("/me")).status).toBe(401);
    expect((await login(u.username, PASSWORD)).status).toBe(401);
    expect((await login(u.username, "nuova-password")).status).toBe(200);
  });
});

describe("email dell'account (dalla 2.35.0)", () => {
  it("vale solo dopo la conferma, in minuscolo, e il link funziona una volta", async () => {
    const u = await newUser();
    expect((await u.post("/me/email", { email: "a@b.it", password: "sbagliata" })).status).toBe(403);
    expect((await u.post("/me/email", { email: "non-email", password: PASSWORD })).status).toBe(400);
    const r = await u.post("/me/email", { email: " Uno@Esempio.IT ", password: PASSWORD });
    expect(r.body).toEqual({ email: null, pending: "uno@esempio.it", available: true });
    const token = tokenOf(await mailTo("uno@esempio.it"));
    expect((await new Client().post("/auth/confirm-email", { token })).status).toBe(200);
    expect((await u.get("/me/email")).body).toEqual({ email: "uno@esempio.it", pending: null, available: true });
    expect((await new Client().post("/auth/confirm-email", { token })).status).toBe(400);
    // il token vero non sta nel database, l'email non esce dal profilo
    expect(JSON.stringify((await u.get(`/users/${u.id}`)).body)).not.toContain("esempio.it");
    expect((await u.post("/me/email/remove", { password: PASSWORD })).body).toEqual({ email: null, pending: null, available: true });
  });

  it("un indirizzo sta su un account solo", async () => {
    const [a, b] = [await newUser(), await newUser()];
    await withEmail(a, "condivisa@esempio.it");
    await b.post("/me/email", { email: "condivisa@esempio.it", password: PASSWORD });
    const token = tokenOf(await vi.waitFor(() => (sent.length === 2 ? sent[1]! : Promise.reject(new Error("aspetta")))));
    expect((await new Client().post("/auth/confirm-email", { token })).status).toBe(409);
  });

  it("alla registrazione è facoltativa: parte il link, vuota va bene, sbagliata no", async () => {
    const body = { displayName: "Prova", password: PASSWORD };
    expect((await new Client("10.7.0.1").post("/auth/register", { ...body, username: "con_email", email: "nuovo@esempio.it" })).status).toBe(201);
    expect((await mailTo("nuovo@esempio.it")).text).toContain("/conferma-email#");
    expect((await new Client("10.7.0.1").post("/auth/register", { ...body, username: "senza_email", email: "" })).status).toBe(201);
    expect((await new Client("10.7.0.1").post("/auth/register", { ...body, username: "email_rotta", email: "boh" })).status).toBe(400);
  });

  it("se Resend rifiuta lo dice e non resta nulla in sospeso", async () => {
    const u = await newUser();
    resendStatus = 422;
    expect((await u.post("/me/email", { email: "x@esempio.it", password: PASSWORD })).status).toBe(500);
    expect((await u.get<{ pending: string | null }>("/me/email")).body.pending).toBeNull();
  });
});

describe("password dimenticata (dalla 2.35.0)", () => {
  it("dal link si sceglie quella nuova e si esce ovunque; il link vale una volta", async () => {
    const u = await newUser();
    await withEmail(u, "dimentico@esempio.it");
    for (const identifier of [`@${u.username.toUpperCase()}`, "Dimentico@esempio.it"]) {
      sent = [];
      expect((await new Client().post("/auth/forgot", { identifier })).body).toEqual({ ok: true });
      await mailTo("dimentico@esempio.it");
    }
    const token = tokenOf(sent[0]!);
    // una password troppo corta non brucia il link
    expect((await new Client().post("/auth/reset", { token, password: "corta" })).status).toBe(400);
    expect((await new Client().post("/auth/reset", { token, password: "tutta-nuova" })).status).toBe(200);
    expect((await u.get("/me")).status).toBe(401);
    expect((await login(u.username, "tutta-nuova")).status).toBe(200);
    expect((await new Client().post("/auth/reset", { token, password: "ancora-una" })).status).toBe(400);
  });

  it("risponde uguale se l'account non esiste o non ha l'email, e non manda nulla", async () => {
    const u = await newUser();
    for (const identifier of ["nessuno_qui", "nessuno@esempio.it", u.username]) {
      const r = await new Client().post("/auth/forgot", { identifier });
      expect([r.status, r.body]).toEqual([200, { ok: true }]);
    }
    await new Promise((r) => setTimeout(r, 100));
    expect(sent).toEqual([]);
  });

  it("un link scaduto o dell'altro tipo non vale", async () => {
    const u = await newUser();
    await withEmail(u, "scaduta@esempio.it");
    await u.post("/me/email", { email: "altra@esempio.it", password: PASSWORD });
    const verify = tokenOf(await mailTo("altra@esempio.it"));
    expect((await new Client().post("/auth/reset", { token: verify, password: "tutta-nuova" })).status).toBe(400);
    sent = [];
    await new Client().post("/auth/forgot", { identifier: u.username });
    const reset = tokenOf(await mailTo("scaduta@esempio.it"));
    await env.DB.prepare("UPDATE account_tokens SET expires_at = 1 WHERE user_id = ?").bind(u.id).run();
    expect((await new Client().post("/auth/reset", { token: reset, password: "tutta-nuova" })).status).toBe(400);
  });
});
