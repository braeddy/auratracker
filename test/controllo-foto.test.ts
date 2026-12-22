import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminReport, Post } from "../src/shared/types";
import { readVerdict, retryPhotoChecks } from "../src/worker/services/photoCheck";
import { circle, newUser } from "./helpers";

// ADMIN_USERNAMES in vitest.config.ts: capo_prova è admin.
const capoPromise = newUser("capo_prova");
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

const run = vi.fn<(model: string, input: unknown) => Promise<unknown>>();
const says = (verdict: string, reason = "none") => run.mockResolvedValue({ choices: [{ message: { content: `\`\`\`json\n{"verdict":"${verdict}","reason":"${reason}"}\n\`\`\`` } }] });
const wait = (p: Promise<unknown>) => void p;

beforeEach(async () => {
  run.mockReset();
  vi.spyOn(env.AI, "run").mockImplementation(run as never);
  await env.DB.batch([env.DB.prepare("DELETE FROM reports"), env.DB.prepare("UPDATE uploads SET check_state = 'ok'")]);
});
afterEach(() => vi.restoreAllMocks());

const state = (key: string) => env.DB.prepare("SELECT check_state, check_reason FROM uploads WHERE key = ?").bind(key).first();
const reports = async () => (await (await capoPromise).get<{ reports: AdminReport[] }>("/admin/reports")).body.reports;

describe("controllo automatico delle foto (dalla 2.36.0)", () => {
  it("legge la risposta del modello; quella che non si capisce vale dubbia", () => {
    expect(readVerdict('{"verdict":"ok","reason":"none"}')).toEqual({ state: "ok", reason: null });
    expect(readVerdict('ecco ```json\n{"verdict":"explicit","reason":"violence"}\n```')).toEqual({ state: "explicit", reason: "violenza" });
    expect(readVerdict("I can't help with that")).toEqual({ state: "doubt", reason: "altro" });
    expect(readVerdict('{"verdict":"boh"}')).toEqual({ state: "doubt", reason: "altro" });
  });

  it("una foto chiaramente esplicita non si carica, né nei post né come foto profilo", async () => {
    const u = await newUser();
    says("explicit", "nudity");
    const before = (await env.BUCKET.list()).objects.length;
    const up = await u.upload("/uploads", PNG);
    expect(up.status).toBe(400);
    expect(JSON.stringify(up.body)).toContain("nudità");
    expect((await u.upload("/me/avatar", PNG)).status).toBe(400);
    expect((await env.BUCKET.list()).objects.length).toBe(before);
    expect(await env.DB.prepare("SELECT avatar_key FROM users WHERE id = ?").bind(u.id).first("avatar_key")).toBeNull();
  });

  it("una foto normale esce senza segnalazioni", async () => {
    const [a] = await circle(1);
    says("ok");
    const key = (await a!.upload("/uploads", PNG)).body.key!;
    expect(await state(key)).toEqual({ check_state: "ok", check_reason: null });
    expect((await a!.post("/posts", { targetUserId: a!.id, body: "io", imageKey: key })).status).toBe(201);
    expect(await reports()).toHaveLength(0);
  });

  it("una foto dubbia esce, ma il team la riceve e la vede anche se non è tra gli amici", async () => {
    const capo = await capoPromise;
    const [a] = await circle(1);
    says("ok");
    const first = (await a!.upload("/uploads", PNG)).body.key!;
    says("doubt", "violence");
    const second = (await a!.upload("/uploads", PNG)).body.key!;
    const res = await a!.post<{ post: Post }>("/posts", { targetUserId: a!.id, body: "graffio", imageKeys: [first, second] });
    expect(res.status).toBe(201);

    const [r, ...others] = await reports();
    expect(others).toHaveLength(0);
    expect(r).toMatchObject({ kind: "post", auto: true, reporter: null, reason: "violenza", postId: res.body.post.id, exists: true });
    expect(r!.media).toEqual([first, second].map((k) => ({ url: `/api/files/${k}`, type: "image" })));
    // il team vede la foto finché la segnalazione è aperta; un estraneo mai
    expect((await (await newUser()).raw(r!.media[1]!.url)).status).toBe(403);
    expect((await capo.raw(r!.media[1]!.url)).status).toBe(200);
    expect((await capo.post(`/admin/reports/${r!.id}`, { action: "remove" })).status).toBe(200);
    expect((await a!.get(`/posts/${res.body.post.id}`)).status).toBe(404);
  });

  it("una foto profilo dubbia: «Togli» toglie solo quella foto, non quella messa dopo", async () => {
    const capo = await capoPromise;
    const u = await newUser();
    says("doubt", "nudity");
    expect((await u.upload("/me/avatar", PNG)).status).toBe(200);
    let [r] = await reports();
    expect(r).toMatchObject({ kind: "user", auto: true, exists: true, reason: "nudita" });
    expect(r!.media).toHaveLength(1);
    expect((await capo.post(`/admin/reports/${r!.id}`, { action: "remove" })).status).toBe(200);
    const avatar = () => env.DB.prepare("SELECT avatar_key FROM users WHERE id = ?").bind(u.id).first<string>("avatar_key");
    expect(await avatar()).toBeNull();

    await u.upload("/me/avatar", PNG);
    says("ok");
    await u.upload("/me/avatar", PNG);
    const mine = await avatar();
    [r] = await reports();
    expect(r!.exists).toBe(false);
    await capo.post(`/admin/reports/${r!.id}`, { action: "remove" });
    expect(await avatar()).toBe(mine);
    // la segnalazione di una persona vera sulla persona resta un'altra cosa
    expect(await reports()).toHaveLength(0);
  });

  it("se il servizio è fermo la foto passa e il cron la ricontrolla", async () => {
    const [a] = await circle(1);
    run.mockRejectedValue(new Error("quota finita"));
    const pubblicata = (await a!.upload("/uploads", PNG)).body.key!;
    const sospesa = (await a!.upload("/uploads", PNG)).body.key!;
    expect(await state(pubblicata)).toEqual({ check_state: "retry", check_reason: null });
    const post = (await a!.post<{ post: Post }>("/posts", { targetUserId: a!.id, body: "x", imageKey: pubblicata })).body.post;
    expect(await retryPhotoChecks(env, Date.now(), wait)).toBe(0);
    expect(run).toHaveBeenCalledTimes(3); // al primo errore si ferma

    says("explicit", "nudity");
    expect(await retryPhotoChecks(env, Date.now(), wait)).toBe(2);
    const open = await reports();
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ postId: post.id, auto: true, reason: "nudita" });
    // quella non ancora pubblicata non si può più usare
    expect((await a!.post("/posts", { targetUserId: a!.id, body: "y", imageKey: sospesa })).status).toBe(400);
    expect(await retryPhotoChecks(env, Date.now(), wait)).toBe(0);
  });

  it("dopo due giorni di errori smette di riprovare; un'immagine illeggibile per il modello è dubbia", async () => {
    const [a] = await circle(1);
    run.mockRejectedValue(new Error("guasto"));
    const key = (await a!.upload("/uploads", PNG)).body.key!;
    await retryPhotoChecks(env, Date.now() + 49 * 60 * 60 * 1000, wait);
    expect(await state(key)).toEqual({ check_state: "failed", check_reason: null });
    run.mockRejectedValue(new Error("AiError: 8006: Invalid data for image"));
    expect(await state((await a!.upload("/uploads", PNG)).body.key!)).toEqual({ check_state: "doubt", check_reason: "altro" });
  });
});
