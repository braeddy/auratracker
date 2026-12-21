import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { AdminUserInfo } from "../src/shared/types";
import { LAST_SEEN_EVERY_MS } from "../src/worker/lib/session";
import { circle, createPost, newUser } from "./helpers";

// ADMIN_USERNAMES in vitest.config.ts contiene capo_prova.
const lastSeen = async (id: string) =>
  (await env.DB.prepare("SELECT last_seen_at FROM users WHERE id = ?").bind(id).first<{ last_seen_at: number | null }>())!.last_seen_at;

describe("ultimo accesso (dalla 2.32.1)", () => {
  it("si aggiorna usando l'app, non solo al login, e si distingue dall'iscrizione", async () => {
    const admin = await newUser("capo_prova");
    const u = await newUser();
    const signup = await lastSeen(u.id);
    expect(signup).not.toBeNull();

    // finta iscrizione e login di 10 giorni fa: l'ultimo accesso resta quello vecchio finché non usa l'app
    const old = Date.now() - 10 * 24 * 60 * 60 * 1000;
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET created_at = ?1, last_seen_at = ?1 WHERE id = ?2").bind(old, u.id),
      env.DB.prepare("UPDATE sessions SET created_at = ?1 WHERE user_id = ?2").bind(old, u.id),
    ]);
    let card = (await admin.get<{ user: AdminUserInfo }>(`/admin/users/${u.username}`)).body.user;
    expect(card.lastLoginAt).toBe(old);

    const before = Date.now();
    expect((await u.get("/me")).status).toBe(200);
    card = (await admin.get<{ user: AdminUserInfo }>(`/admin/users/${u.username}`)).body.user;
    expect(card.createdAt).toBe(old);
    expect(card.lastSignInAt).toBe(old);
    expect(card.lastLoginAt).toBeGreaterThanOrEqual(before);
  });

  it("non riscrive a ogni richiesta: al massimo una volta ogni 5 minuti", async () => {
    const u = await newUser();
    const recent = Date.now() - LAST_SEEN_EVERY_MS / 2;
    await env.DB.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").bind(recent, u.id).run();
    await u.get("/me");
    expect(await lastSeen(u.id)).toBe(recent);
  });

  it("la migrazione 0029 ricava l'ultimo accesso dall'ultima traccia lasciata", async () => {
    const [first, friend] = await circle(2);
    const u = first!;
    const post = await createPost(friend!, u.id, "1");
    await env.DB.batch([
      env.DB.prepare("DELETE FROM feed_votes WHERE user_id = ?").bind(u.id),
      env.DB.prepare("DELETE FROM feed_reactions WHERE user_id = ?").bind(u.id),
    ]);
    const login = Date.now() - 20 * 24 * 60 * 60 * 1000;
    const comment = login + 1000;
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET last_seen_at = NULL WHERE id = ?").bind(u.id),
      env.DB.prepare("UPDATE sessions SET created_at = ? WHERE user_id = ?").bind(login, u.id),
    ]);
    const quiet = await newUser(); // nessuna traccia oltre al login
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET last_seen_at = NULL WHERE id = ?").bind(quiet.id),
      env.DB.prepare("UPDATE sessions SET created_at = ? WHERE user_id = ?").bind(login, quiet.id),
    ]);
    await env.DB.prepare("INSERT INTO feed_comments (id, post_id, author_id, body, created_at) VALUES ('c-0029', ?, ?, 'x', ?)").bind(post.id, u.id, comment).run();
    // stessa query di migrations/0029_ultimo_accesso.sql
    await env.DB.prepare(
      `UPDATE users SET last_seen_at = NULLIF(MAX(
         COALESCE((SELECT MAX(created_at) FROM sessions WHERE user_id = users.id), 0),
         COALESCE((SELECT MAX(created_at) FROM feed_posts WHERE author_id = users.id), 0),
         COALESCE((SELECT MAX(updated_at) FROM feed_votes WHERE user_id = users.id), 0),
         COALESCE((SELECT MAX(created_at) FROM feed_comments WHERE author_id = users.id), 0),
         COALESCE((SELECT MAX(created_at) FROM feed_reactions WHERE user_id = users.id), 0)
       ), 0)
       WHERE last_seen_at IS NULL`,
    ).run();
    expect(await lastSeen(u.id)).toBe(comment);
    expect(await lastSeen(quiet.id)).toBe(login);
  });
});
