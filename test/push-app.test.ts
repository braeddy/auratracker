import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetNativePushCache } from "../src/worker/services/nativePush";
import { flushPush } from "../src/worker/services/push";
import { circle, createPost, newUser } from "./helpers";

const IOS = "a1".repeat(32);
const IOS_DEV = "b2".repeat(32);
const ANDROID = "fcm-token_di:prova-1234567890abcdefghij";

const pem = (der: ArrayBuffer) =>
  `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...new Uint8Array(der))).replace(/.{64}/g, "$&\n")}\n-----END PRIVATE KEY-----\n`;

async function testKeys() {
  const ec = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const rsa = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const apnsKey = pem((await crypto.subtle.exportKey("pkcs8", ec.privateKey)) as ArrayBuffer);
  const fcm = { project_id: "aura-prova", client_email: "push@aura-prova.iam.gserviceaccount.com", private_key: pem((await crypto.subtle.exportKey("pkcs8", rsa.privateKey)) as ArrayBuffer) };
  return {
    apnsPublic: ec.publicKey,
    env: { ...env, APNS_KEY: apnsKey, APNS_KEY_ID: "KEYID12345", APNS_TEAM_ID: "TEAM123456", FCM_SERVICE_ACCOUNT: JSON.stringify(fcm) } as Env,
  };
}

const b64urlToBytes = (s: string) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (ch) => ch.charCodeAt(0));

afterEach(() => {
  vi.restoreAllMocks();
  resetNativePushCache();
});

describe("token dei dispositivi dell'app (dalla 2.26.0)", () => {
  it("registra, aggiorna e toglie i token; rifiuta quelli malformati", async () => {
    const u = await newUser();
    expect((await u.post("/push/app/register", { platform: "ios", token: IOS.toUpperCase() })).status).toBe(201);
    expect((await u.post("/push/app/register", { platform: "ios", token: IOS })).status).toBe(201); // stesso token: una riga sola
    expect((await u.post("/push/app/register", { platform: "android", token: ANDROID })).status).toBe(201);
    expect((await u.post("/push/app/register", { platform: "ios", token: "non-esadecimale" })).status).toBe(400);
    expect((await u.post("/push/app/register", { platform: "windows", token: IOS })).status).toBe(400);
    const rows = await env.DB.prepare("SELECT token, platform, sandbox FROM device_push_tokens WHERE user_id = ? ORDER BY platform").bind(u.id).all();
    expect(rows.results).toEqual([
      { token: ANDROID, platform: "android", sandbox: 0 },
      { token: IOS, platform: "ios", sandbox: 0 },
    ]);
    await u.post("/push/app/unregister", { token: ANDROID });
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM device_push_tokens WHERE user_id = ?").bind(u.id).first<{ n: number }>())!.n).toBe(1);
  });

  it("lo stesso telefono con un altro account passa al nuovo account", async () => {
    const [a, b] = [await newUser(), await newUser()];
    await a.post("/push/app/register", { platform: "ios", token: IOS });
    await b.post("/push/app/register", { platform: "ios", token: IOS });
    expect(await env.DB.prepare("SELECT user_id FROM device_push_tokens WHERE token = ?").bind(IOS).first("user_id")).toBe(b.id);
  });

  it("uscendo dall'account il token se ne va con la sessione", async () => {
    const u = await newUser();
    await u.post("/push/app/register", { platform: "android", token: ANDROID });
    await u.post("/auth/logout");
    expect(await env.DB.prepare("SELECT 1 FROM device_push_tokens WHERE token = ?").bind(ANDROID).first()).toBeNull();
  });

  it("tiene al massimo 10 dispositivi, quelli usati più di recente", async () => {
    const u = await newUser();
    for (let i = 0; i < 12; i++) await u.post("/push/app/register", { platform: "ios", token: i.toString(16).padStart(2, "0").repeat(32) });
    const { results } = await env.DB.prepare("SELECT token FROM device_push_tokens WHERE user_id = ?").bind(u.id).all<{ token: string }>();
    expect(results).toHaveLength(10);
    expect(results.map((r) => r.token)).not.toContain("00".repeat(32));
  });

  it("senza chiavi sul server le piattaforme risultano spente", async () => {
    const u = await newUser();
    expect((await u.get("/push/app")).body).toEqual({ ios: false, android: false });
  });
});

describe("invio delle push dell'app", () => {
  it("manda a APNs (produzione e prova) e FCM, rispetta le preferenze e toglie i token scaduti", async () => {
    const { env: pushEnv, apnsPublic } = await testKeys();
    const [a, b, c] = await circle(3);
    await c!.post("/push/app/register", { platform: "ios", token: IOS });
    await c!.post("/push/app/register", { platform: "ios", token: IOS_DEV, sandbox: true });
    await b!.post("/push/app/register", { platform: "android", token: ANDROID });

    const calls: { url: string; headers: Headers; body: string }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const req = new Request(input as RequestInfo, init);
      const body = await req.text();
      calls.push({ url: req.url, headers: req.headers, body });
      if (req.url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "accesso-google", expires_in: 3600 });
      if (req.url.includes("api.sandbox.push.apple.com")) return Response.json({ reason: "BadDeviceToken" }, { status: 400 });
      return new Response(null, { status: 200 });
    });

    // a pubblica un post su c: c riceve «post su di te» (iOS), b «dai la tua aura» (Android)
    const post = await createPost(a!, c!.id, "1");
    const sent = await flushPush(pushEnv);
    expect(sent).toBe(2);

    const apns = calls.find((x) => x.url === `https://api.push.apple.com/3/device/${IOS}`)!;
    expect(apns.headers.get("apns-topic")).toBe("it.auratracker.app");
    expect(apns.headers.get("apns-push-type")).toBe("alert");
    expect(apns.headers.get("apns-collapse-id")).toBe(post.id);
    expect(JSON.parse(apns.body)).toMatchObject({ aps: { alert: { title: "👀 Un post su di te" }, "thread-id": post.id }, url: `/?post=${post.id}` });
    // il JWT è firmato ES256 con la chiave giusta
    const jwt = apns.headers.get("authorization")!.replace(/^bearer /, "");
    const [h, p, s] = jwt.split(".");
    expect(JSON.parse(atob(h!))).toEqual({ kid: "KEYID12345", typ: "JWT", alg: "ES256" });
    expect(JSON.parse(atob(p!)).iss).toBe("TEAM123456");
    const valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, apnsPublic, b64urlToBytes(s!), new TextEncoder().encode(`${h}.${p}`));
    expect(valid).toBe(true);

    expect(calls.some((x) => x.url === `https://api.sandbox.push.apple.com/3/device/${IOS_DEV}`)).toBe(true);
    // il token di prova rifiutato (BadDeviceToken) è stato tolto, quello buono resta
    expect(await env.DB.prepare("SELECT 1 FROM device_push_tokens WHERE token = ?").bind(IOS_DEV).first()).toBeNull();
    expect(await env.DB.prepare("SELECT 1 FROM device_push_tokens WHERE token = ?").bind(IOS).first()).not.toBeNull();

    const fcm = calls.find((x) => x.url === "https://fcm.googleapis.com/v1/projects/aura-prova/messages:send")!;
    expect(fcm.headers.get("authorization")).toBe("Bearer accesso-google");
    expect(JSON.parse(fcm.body).message).toMatchObject({ token: ANDROID, notification: { title: "✨ Dai la tua aura" }, data: { url: `/?post=${post.id}` } });

    // niente da rimandare
    calls.length = 0;
    expect(await flushPush(pushEnv)).toBe(0);
    expect(calls).toEqual([]);
  });

  it("FCM: un token non più registrato viene tolto; senza preferenza non parte nulla", async () => {
    const { env: pushEnv } = await testKeys();
    const [a, b, c] = await circle(3);
    await b!.post("/push/app/register", { platform: "android", token: ANDROID });
    await c!.post("/push/app/register", { platform: "ios", token: IOS });
    await c!.put("/me/settings", { push: { post_about_you: false, vote_needed: true, vote_closed: true } });
    const urls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const req = new Request(input as RequestInfo, init);
      urls.push(req.url);
      if (req.url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "x", expires_in: 3600 });
      return Response.json({ error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } }, { status: 404 });
    });
    await createPost(a!, c!.id, "1");
    expect(await flushPush(pushEnv)).toBe(0);
    expect(urls.some((u) => u.includes("apple"))).toBe(false); // c ha spento «post su di te»
    expect(await env.DB.prepare("SELECT 1 FROM device_push_tokens WHERE token = ?").bind(ANDROID).first()).toBeNull();
  });
});
