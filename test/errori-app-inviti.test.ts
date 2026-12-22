import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { configureClientErrors, describeError } from "../src/shared/client-errors";
import { isOlderVersion } from "../src/shared/version";
import type { AdminOverview, InviteInfo } from "../src/shared/types";
import { appUpdateInfo, wellKnown, type AppConfigEnv } from "../src/worker/lib/app-config";
import { MAX_PER_IP, scrub } from "../src/worker/services/clientErrors";
import { circle, Client, newUser } from "./helpers";

const capoPromise = newUser("capo_prova");
const withVars = (vars: Partial<AppConfigEnv>) => ({ ...env, ...vars }) as unknown as Env;

describe("errori mandati da app e sito (dalla 2.36.0)", () => {
  beforeEach(() => env.DB.batch([env.DB.prepare("DELETE FROM monitor_errors"), env.DB.prepare("DELETE FROM login_attempts")]));
  const last = () => env.DB.prepare("SELECT source, message FROM monitor_errors ORDER BY at DESC LIMIT 1").first<{ source: string; message: string }>();
  const error = { source: "app", version: "0.32.0", platform: "ios 26", screen: "/u/…", message: "TypeError: x è undefined" };

  it("si salvano anche senza accesso, senza dati personali", async () => {
    const guest = new Client("10.9.0.1");
    expect((await guest.post("/client-error", { ...error, message: "Errore per mario@example.com", fatal: true })).status).toBe(200);
    expect(await last()).toEqual({ source: "app ios 26 0.32.0 · /u/…", message: "[chiusura] Errore per <email>" });
  });

  it("rifiuta i dati sbagliati e oltre il limite per indirizzo si ferma", async () => {
    const guest = new Client("10.9.0.2");
    expect((await guest.post("/client-error", { source: "altro", message: "x" })).status).toBe(400);
    for (let i = 0; i < MAX_PER_IP; i++) expect((await guest.post("/client-error", error)).status).toBe(200);
    expect((await guest.post("/client-error", error)).status).toBe(429);
    expect((await new Client("10.9.0.3").post("/client-error", error)).status).toBe(200);
  });

  it("scrub toglie email, id, codici e parametri dei link", () => {
    expect(scrub("a@b.it 3f2a1b4c-1111-2222-3333-444455556666 /i/abcd2345 /x?token=1")).toBe("<email> <id> /i/<codice> /x?…");
  });

  it("dal telefono partono solo gli errori imprevisti, una volta sola e al massimo 5", () => {
    configureClientErrors({ source: "sito", version: "2.36.0", platform: "prova", screen: () => "/p/123?x=1", enabled: true });
    expect(describeError(new TypeError("Failed to fetch"))).toBeNull();
    expect(describeError(new Error("rotto"))).toMatchObject({ message: "Error: rotto", screen: "/p/…" });
    expect(describeError(new Error("rotto"))).toBeNull();
    for (let i = 0; i < 4; i++) expect(describeError(new Error(`rotto ${i}`))).not.toBeNull();
    expect(describeError(new Error("uno di troppo"))).toBeNull();
  });
});

describe("versione dell'app (dalla 2.36.0)", () => {
  it("confronta i numeri e, se non si leggono, lascia entrare", () => {
    expect(isOlderVersion("0.9.0", "0.10.0")).toBe(true);
    expect(isOlderVersion("1.0.0", "1.0.0")).toBe(false);
    expect(isOlderVersion("1.0.1", "1.0.0")).toBe(false);
    expect(isOlderVersion("1.0.0", "boh")).toBe(false);
  });

  it("/version dice la versione minima; un valore scritto male non blocca nessuno", async () => {
    const res = await new Client().get<{ app: { min: string } }>("/version");
    expect(res.body.app.min).toBe("0.0.0");
    expect(appUpdateInfo(withVars({ APP_MIN_VERSION: "1.2" })).min).toBe("0.0.0");
    expect(appUpdateInfo(withVars({ APP_MIN_VERSION: "1.2.0", APP_STORE_URL: "https://apps.apple.com/x" }))).toMatchObject({ min: "1.2.0", ios: "https://apps.apple.com/x" });
  });

  it("si salva con l'ultimo accesso e la vede solo la dashboard admin", async () => {
    const capo = await capoPromise;
    const u = await newUser();
    await env.DB.prepare("UPDATE users SET last_seen_at = 0 WHERE id = ?").bind(u.id).run();
    await u.raw("/api/me", { "x-aura-client": "app", "x-aura-version": "0.32.0", "x-aura-platform": "ios" });
    expect(await env.DB.prepare("SELECT app_version FROM users WHERE id = ?").bind(u.id).first("app_version")).toBe("iOS 0.32.0");
    // dal sito la versione dell'app resta
    await env.DB.prepare("UPDATE users SET last_seen_at = 0 WHERE id = ?").bind(u.id).run();
    await u.get("/me");
    expect(await env.DB.prepare("SELECT app_version FROM users WHERE id = ?").bind(u.id).first("app_version")).toBe("iOS 0.32.0");
    expect((await capo.get<AdminOverview>("/admin/overview")).body.appVersions).toContainEqual({ version: "iOS 0.32.0", users: 1 });
  });
});

describe("link d'invito (dalla 2.36.0)", () => {
  const codeOf = async (u: Client) => (await u.get<{ code: string }>("/me/invite")).body.code;

  it("il codice è personale e resta lo stesso, anche con due richieste insieme", async () => {
    const [a, b] = [await newUser(), await newUser()];
    const [x, y] = await Promise.all([codeOf(a), codeOf(a)]);
    expect(x).toMatch(/^[a-z0-9]{8}$/);
    expect(y).toBe(x);
    expect(await codeOf(a)).toBe(x);
    expect(await codeOf(b)).not.toBe(x);
    expect((await new Client().get("/me/invite")).status).toBe(401);
  });

  it("da ospite solo nome e username; con l'accesso il rapporto, fino all'amicizia", async () => {
    const [a, b] = [await newUser(), await newUser()];
    await env.DB.prepare("UPDATE users SET avatar_key = 'avatar/x' WHERE id = ?").bind(a.id).run();
    const code = await codeOf(a);
    const guest = (await new Client().get<InviteInfo>(`/invite/${code.toUpperCase()}`)).body;
    expect(guest).toMatchObject({ user: { id: a.id, avatarUrl: null }, friendship: null });
    expect((await a.get<InviteInfo>(`/invite/${code}`)).body.friendship).toBe("self");
    const seen = (await b.get<InviteInfo>(`/invite/${code}`)).body;
    expect(seen).toMatchObject({ user: { avatarUrl: "/api/files/avatar/x" }, friendship: "none" });
    await b.post(`/friends/${a.id}`);
    expect((await b.get<InviteInfo>(`/invite/${code}`)).body.friendship).toBe("outgoing");
    await a.post(`/friends/${b.id}`);
    expect((await b.get<InviteInfo>(`/invite/${code}`)).body.friendship).toBe("friends");
  });

  it("non vale se sbagliato, con un blocco o con l'account sospeso", async () => {
    const [a, b] = await circle(2);
    const code = await codeOf(a!);
    expect((await b!.get("/invite/zzzzzzzz")).status).toBe(404);
    expect((await b!.get("/invite/x'--")).status).toBe(404);
    await env.DB.prepare("INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, 1)").bind(a!.id, b!.id).run();
    expect((await b!.get(`/invite/${code}`)).status).toBe(404);
    await env.DB.prepare("UPDATE users SET suspended_at = 1 WHERE id = ?").bind(a!.id).run();
    expect((await new Client().get(`/invite/${code}`)).status).toBe(404);
  });
});

describe("file che collegano i link all'app (dalla 2.36.0)", () => {
  const read = async (path: string, vars: Partial<AppConfigEnv>) => (await wellKnown(withVars(vars), path)!.json()) as unknown;
  const APPLE = "/.well-known/apple-app-site-association";
  const ANDROID = "/.well-known/assetlinks.json";

  it("vuoti finché mancano gli account, ma sempre JSON", async () => {
    for (const path of [APPLE, ANDROID]) {
      const res = await SELF.fetch(`https://aura.test${path}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("application/json");
    }
    expect(await read(APPLE, { APPLE_TEAM_ID: "" })).toEqual({ applinks: { details: [] } });
    expect(await read(ANDROID, { ANDROID_CERT_SHA256: "" })).toEqual([]);
    expect(wellKnown(env, "/i/abc")).toBeNull();
  });

  it("con Team ID e impronte indicano l'app", async () => {
    expect(await read(APPLE, { APPLE_TEAM_ID: "ABCDE12345" })).toMatchObject({
      applinks: { details: [{ appIDs: ["ABCDE12345.it.auratracker.app"], components: [{ "/": "/i/*" }, { "/": "/p/*" }, { "/": "/u/*" }] }] },
    });
    expect(await read(ANDROID, { ANDROID_CERT_SHA256: "AA:BB, CC:DD" })).toMatchObject([
      { target: { package_name: "it.auratracker.app", sha256_cert_fingerprints: ["AA:BB", "CC:DD"] } },
    ]);
  });
});
