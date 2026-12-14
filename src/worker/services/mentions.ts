import { extractMentions } from "../../shared/mentions";
import type { UserPublic } from "../../shared/types";
import { toUserPublic, type UserRow } from "../types";
import { blockedBetweenSql, VISIBLE_SQL } from "./posts";

/**
 * Chi avvisare per le «@» di un commento (dalla 2.18.0): le persone citate che esistono, che non sono chi
 * scrive, che possono vedere il post e che non hanno un blocco con chi scrive. Le altre «@» restano testo.
 */
export async function mentionRecipients(db: D1Database, postId: string, authorId: string, body: string): Promise<string[]> {
  const names = extractMentions(body);
  if (names.length === 0) return [];
  const { results } = await db
    .prepare(`SELECT id FROM users WHERE LOWER(username) IN (${names.map((_, i) => `?${i + 1}`).join(",")})`)
    .bind(...names)
    .all<{ id: string }>();
  const ok: string[] = [];
  for (const { id } of results) {
    if (id === authorId) continue;
    // ?1 = chi è citato (per VISIBLE_SQL), ?2 = il post, ?3 = chi scrive
    const row = await db
      .prepare(`SELECT 1 FROM feed_posts p WHERE p.id = ?2 AND ${VISIBLE_SQL} AND NOT ${blockedBetweenSql("?1", "?3")}`)
      .bind(id, postId, authorId)
      .first();
    if (row) ok.push(id);
  }
  return ok;
}

export function mentionNotificationStmts(db: D1Database, userIds: string[], n: { postId: string; commentId: string; actorId: string }, now = Date.now()) {
  return userIds.map((uid) =>
    db
      .prepare("INSERT INTO mention_notifications (id, user_id, post_id, comment_id, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), uid, n.postId, n.commentId, n.actorId, now),
  );
}

/** Le persone citate nei testi (username in minuscolo → persona), per rendere i nomi toccabili. */
export async function mentionedUsers(db: D1Database, bodies: string[]): Promise<Map<string, UserPublic>> {
  const names = [...new Set(bodies.flatMap(extractMentions))].slice(0, 200);
  const map = new Map<string, UserPublic>();
  if (names.length === 0) return map;
  const { results } = await db
    .prepare(`SELECT id, username, display_name, avatar_key, verified_at FROM users WHERE LOWER(username) IN (${names.map((_, i) => `?${i + 1}`).join(",")})`)
    .bind(...names)
    .all<UserRow>();
  for (const r of results) map.set(r.username.toLowerCase(), toUserPublic(r));
  return map;
}

/** Le persone citate in un testo, nell'ordine in cui compaiono. */
export function mentionsIn(body: string, users: Map<string, UserPublic>): UserPublic[] {
  return extractMentions(body)
    .map((n) => users.get(n))
    .filter((u): u is UserPublic => !!u);
}
