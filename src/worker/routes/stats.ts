import { Hono } from "hono";
import { compareAura } from "../../shared/aura";
import type { AuraPoint, LeaderboardEntry, MemberProfile, Role } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { requireMember } from "../lib/membership";
import { queryPosts } from "../services/posts";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface LbRow extends UserRow {
  role: Role;
  aura: string;
  joined_at: number;
  week_ago: string | null;
}

/** Classifica esatta: ordinata con BigInt (aura_sort REAL serve solo all'indice). */
async function leaderboard(db: D1Database, groupId: string, now = Date.now()): Promise<LeaderboardEntry[]> {
  const weekAgo = now - WEEK_MS;
  const { results } = await db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.avatar_key, gm.role, gm.aura, gm.joined_at,
              (SELECT h.total_after FROM aura_history h
                WHERE h.group_id = gm.group_id AND h.user_id = gm.user_id AND h.created_at <= ?2
                ORDER BY h.created_at DESC LIMIT 1) AS week_ago
         FROM group_members gm JOIN users u ON u.id = gm.user_id
        WHERE gm.group_id = ?1
        ORDER BY gm.aura_sort DESC`,
    )
    .bind(groupId, weekAgo)
    .all<LbRow>();

  const byName = (a: LbRow, b: LbRow) => a.display_name.localeCompare(b.display_name, "it");
  const current = [...results].sort((a, b) => compareAura(b.aura, a.aura) || byName(a, b));
  // Posizioni di 7 giorni fa, solo tra chi era già nel gruppo.
  const past = results
    .filter((r) => r.joined_at <= weekAgo)
    .map((r) => ({ id: r.id, aura: r.week_ago ?? "0", row: r }))
    .sort((a, b) => compareAura(b.aura, a.aura) || byName(a.row, b.row));
  const pastRank = new Map(past.map((p, i) => [p.id, i + 1]));

  return current.map((r, i) => ({
    rank: i + 1,
    user: toUserPublic(r),
    role: r.role,
    aura: r.aura,
    weekAgoAura: r.joined_at <= weekAgo ? (r.week_ago ?? "0") : "0",
    weekAgoRank: pastRank.get(r.id) ?? null,
  }));
}

export const statsRoutes = new Hono<AppEnv>();

statsRoutes.get("/:groupId/leaderboard", async (c) => {
  const groupId = c.req.param("groupId");
  await requireMember(c.env.DB, groupId, c.get("user").id);
  return c.json({ leaderboard: await leaderboard(c.env.DB, groupId) });
});

statsRoutes.get("/:groupId/members/:userId/profile", async (c) => {
  const me = c.get("user");
  const { groupId, userId } = c.req.param();
  const db = c.env.DB;
  await requireMember(db, groupId, me.id);

  const lb = await leaderboard(db, groupId);
  const entry = lb.find((e) => e.user.id === userId);
  if (!entry) throw new ApiError("NOT_FOUND", "Questo utente non fa parte del gruppo.");
  const joined = await db
    .prepare("SELECT joined_at FROM group_members WHERE group_id = ? AND user_id = ?")
    .bind(groupId, userId)
    .first<{ joined_at: number }>();

  const { results: hist } = await db
    .prepare("SELECT post_id, delta, total_after, created_at FROM aura_history WHERE group_id = ? AND user_id = ? ORDER BY created_at ASC")
    .bind(groupId, userId)
    .all<{ post_id: string; delta: string; total_after: string; created_at: number }>();

  const history: AuraPoint[] = [{ t: joined!.joined_at, total: "0" }, ...hist.map((h) => ({ t: h.created_at, total: h.total_after }))];
  let best: (typeof hist)[number] | null = null;
  let worst: (typeof hist)[number] | null = null;
  for (const h of hist) {
    const d = BigInt(h.delta);
    if (d > 0n && (!best || d > BigInt(best.delta))) best = h;
    if (d < 0n && (!worst || d < BigInt(worst.delta))) worst = h;
  }

  const posts = await queryPosts(db, me.id, "p.group_id = ?2 AND p.target_user_id = ?3", [groupId, userId], "ORDER BY p.created_at DESC, p.id DESC LIMIT 20");

  const profile: MemberProfile = {
    member: { user: entry.user, role: entry.role, aura: entry.aura, joinedAt: joined!.joined_at },
    rank: entry.rank,
    history,
    bestGain: best ? { postId: best.post_id, delta: best.delta } : null,
    worstLoss: worst ? { postId: worst.post_id, delta: worst.delta } : null,
    posts,
  };
  return c.json(profile);
});
