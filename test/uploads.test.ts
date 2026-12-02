import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../src/worker/index";
import type { GroupDetail, Post } from "../src/shared/types";
import { newUser } from "./helpers";

// PNG minimo valido (1x1)
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
  (ch) => ch.charCodeAt(0),
);

async function group() {
  const [a, b, c] = [await newUser(), await newUser(), await newUser()];
  const g = (await a.post<{ group: GroupDetail }>("/groups", { name: "Foto" })).body.group;
  await b.post(`/invites/${g.inviteCode}/join`);
  await c.post(`/invites/${g.inviteCode}/join`);
  return { a, b, c, g };
}

describe("foto e avatar su R2", () => {
  it("rifiuta file che non sono immagini anche se dichiarati come tali, e quelli troppo grandi", async () => {
    const { a, g } = await group();
    const html = new TextEncoder().encode("<script>alert(1)</script>");
    const r1 = await a.upload(`/uploads?groupId=${g.id}`, html, "image/png");
    expect(r1.status).toBe(400);
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>');
    expect((await a.upload(`/uploads?groupId=${g.id}`, svg, "image/svg+xml")).status).toBe(400);
    const big = new Uint8Array(5 * 1024 * 1024 + 10);
    big.set(PNG);
    expect((await a.upload(`/uploads?groupId=${g.id}`, big)).status).toBe(400);
    expect((await (await newUser()).upload(`/uploads?groupId=${g.id}`, PNG)).status).toBe(403);
  });

  it("foto del post: caricata, allegata e visibile solo ai membri del gruppo", async () => {
    const { a, b, c, g } = await group();
    const up = await a.upload(`/uploads?groupId=${g.id}`, PNG);
    expect(up.status).toBe(201);
    const key = up.body.key!;
    expect(key).toMatch(new RegExp(`^posts/${g.id}/[0-9a-f-]{36}\\.png$`));

    // Un altro membro non può usare la foto caricata da me
    const stolen = await b.post(`/groups/${g.id}/posts`, { targetUserId: c.id, body: "x", proposedValue: "1", imageKey: key });
    expect(stolen.status).toBe(400);

    const post = (await a.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: c.id, body: "x", proposedValue: "1", imageKey: key })).body.post;
    expect(post.imageUrl).toBe(`/api/files/${key}`);
    // Già usata: non si riallega
    expect((await a.post(`/groups/${g.id}/posts`, { targetUserId: c.id, body: "y", proposedValue: "1", imageKey: key })).status).toBe(400);

    const res = await b.raw(post.imageUrl!);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toContain("private");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG);

    const outsider = await newUser();
    const r403 = await outsider.raw(post.imageUrl!);
    expect(r403.status).toBe(403);
    await r403.body?.cancel();
    const traversal = await b.raw(`/api/files/posts/${g.id}/../../avatars/x.png`);
    expect(traversal.status).toBe(404);
    await traversal.body?.cancel();
  });

  it("avatar: caricamento, sostituzione (il vecchio file viene eliminato) e rimozione", async () => {
    const a = await newUser();
    const r1 = await a.upload("/me/avatar", PNG);
    expect(r1.status).toBe(200);
    const url1 = r1.body.user!.avatarUrl!;
    expect(url1).toMatch(/^\/api\/files\/avatars\//);
    const r2 = await a.upload("/me/avatar", PNG);
    const url2 = r2.body.user!.avatarUrl!;
    expect(url2).not.toBe(url1);
    expect(await env.BUCKET.head(url1.replace("/api/files/", ""))).toBeNull();
    expect((await a.get<{ user: { avatarUrl: string } }>("/me")).body.user.avatarUrl).toBe(url2);
    const del = await a.delete<{ user: { avatarUrl: string | null } }>("/me/avatar");
    expect(del.body.user.avatarUrl).toBeNull();
    expect(await env.BUCKET.head(url2.replace("/api/files/", ""))).toBeNull();
  });

  it("il cron elimina le foto caricate ma mai pubblicate dopo 24 ore", async () => {
    const { a, g } = await group();
    const key = (await a.upload(`/uploads?groupId=${g.id}`, PNG)).body.key!;
    await env.DB.prepare("UPDATE uploads SET created_at = ? WHERE key = ?").bind(Date.now() - 25 * 60 * 60 * 1000, key).run();
    const ctx = createExecutionContext();
    await worker.scheduled(createScheduledController({ cron: "*/5 * * * *" }), env, ctx);
    await waitOnExecutionContext(ctx);
    expect(await env.BUCKET.head(key)).toBeNull();
    expect(await env.DB.prepare("SELECT 1 FROM uploads WHERE key = ?").bind(key).first()).toBeNull();
  });
});
