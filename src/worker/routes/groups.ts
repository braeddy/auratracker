import { Hono } from "hono";
import { groupSchema, inviteCodeSchema, memberRoleSchema } from "../../shared/schemas";
import type { GroupDetail, GroupSummary, InvitePreview, Member, Role } from "../../shared/types";
import { randomInviteCode } from "../lib/crypto";
import { hitLimit } from "../lib/ratelimit";
import { deletePrefix } from "../services/uploads";
import { ApiError } from "../lib/errors";
import { PENDING_VOTES_SQL, requireAdmin, requireMember } from "../lib/membership";
import { parse, readJson } from "../lib/validate";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

interface GroupRow {
  id: string;
  name: string;
  description: string;
  emoji: string;
  image_key: string | null;
  invite_code: string;
  created_at: number;
  role: Role;
  aura: string;
  member_count: number;
  pending_votes: number;
}

function toSummary(r: GroupRow): GroupSummary {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    emoji: r.emoji,
    imageUrl: r.image_key ? `/api/files/${r.image_key}` : null,
    role: r.role,
    myAura: r.aura,
    memberCount: r.member_count,
    pendingVotes: r.pending_votes,
  };
}

const GROUP_SELECT = `
  SELECT g.id, g.name, g.description, g.emoji, g.image_key, g.invite_code, g.created_at,
         gm.role, gm.aura,
         (SELECT COUNT(*) FROM group_members x WHERE x.group_id = g.id) AS member_count,
         (${PENDING_VOTES_SQL}) AS pending_votes
    FROM group_members gm JOIN groups g ON g.id = gm.group_id
   WHERE gm.user_id = ?1`;

async function loadGroup(db: D1Database, groupId: string, userId: string): Promise<GroupDetail> {
  const r = await db.prepare(`${GROUP_SELECT} AND g.id = ?3`).bind(userId, Date.now(), groupId).first<GroupRow>();
  if (!r) throw new ApiError("NOT_MEMBER");
  return { ...toSummary(r), inviteCode: r.invite_code, createdAt: r.created_at };
}

/** Genera un codice invito non ancora usato. */
async function uniqueInviteCode(db: D1Database) {
  for (let i = 0; i < 10; i++) {
    const code = randomInviteCode(8);
    if (!(await db.prepare("SELECT 1 FROM groups WHERE invite_code = ?").bind(code).first())) return code;
  }
  throw new ApiError("INTERNAL", "Impossibile generare un codice invito. Riprova.");
}

export const groupRoutes = new Hono<AppEnv>();

groupRoutes.get("/", async (c) => {
  const me = c.get("user");
  const { results } = await c.env.DB.prepare(`${GROUP_SELECT} ORDER BY pending_votes > 0 DESC, g.name COLLATE NOCASE`)
    .bind(me.id, Date.now())
    .all<GroupRow>();
  return c.json({ groups: results.map(toSummary) });
});

groupRoutes.post("/", async (c) => {
  const me = c.get("user");
  const input = await readJson(c, groupSchema);
  const id = crypto.randomUUID();
  const now = Date.now();
  const code = await uniqueInviteCode(c.env.DB);
  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO groups (id, name, description, emoji, invite_code, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).bind(id, input.name, input.description, input.emoji, code, me.id, now),
    c.env.DB.prepare("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)").bind(id, me.id, now),
  ]);
  return c.json({ group: await loadGroup(c.env.DB, id, me.id) }, 201);
});

groupRoutes.get("/:groupId", async (c) => {
  return c.json({ group: await loadGroup(c.env.DB, c.req.param("groupId"), c.get("user").id) });
});

groupRoutes.patch("/:groupId", async (c) => {
  const me = c.get("user");
  const groupId = c.req.param("groupId");
  await requireAdmin(c.env.DB, groupId, me.id);
  const input = await readJson(c, groupSchema);
  await c.env.DB.prepare("UPDATE groups SET name = ?, description = ?, emoji = ? WHERE id = ?")
    .bind(input.name, input.description, input.emoji, groupId)
    .run();
  return c.json({ group: await loadGroup(c.env.DB, groupId, me.id) });
});

groupRoutes.post("/:groupId/invite-code", async (c) => {
  const me = c.get("user");
  const groupId = c.req.param("groupId");
  await requireAdmin(c.env.DB, groupId, me.id);
  const code = await uniqueInviteCode(c.env.DB);
  await c.env.DB.prepare("UPDATE groups SET invite_code = ? WHERE id = ?").bind(code, groupId).run();
  return c.json({ inviteCode: code });
});

groupRoutes.get("/:groupId/members", async (c) => {
  const groupId = c.req.param("groupId");
  await requireMember(c.env.DB, groupId, c.get("user").id);
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.avatar_key, gm.role, gm.aura, gm.joined_at
       FROM group_members gm JOIN users u ON u.id = gm.user_id
      WHERE gm.group_id = ?
      ORDER BY gm.role = 'admin' DESC, u.display_name COLLATE NOCASE`,
  )
    .bind(groupId)
    .all<UserRow & { role: Role; aura: string; joined_at: number }>();
  const members: Member[] = results.map((r) => ({ user: toUserPublic(r), role: r.role, aura: r.aura, joinedAt: r.joined_at }));
  return c.json({ members });
});

groupRoutes.patch("/:groupId/members/:userId", async (c) => {
  const me = c.get("user");
  const { groupId, userId } = c.req.param();
  await requireAdmin(c.env.DB, groupId, me.id);
  const { role } = await readJson(c, memberRoleSchema);
  if (userId === me.id && role === "member") {
    const admins = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM group_members WHERE group_id = ? AND role = 'admin'")
      .bind(groupId)
      .first<{ n: number }>();
    if ((admins?.n ?? 0) <= 1) throw new ApiError("CONFLICT", "Il gruppo deve avere almeno un admin.");
  }
  const res = await c.env.DB.prepare("UPDATE group_members SET role = ? WHERE group_id = ? AND user_id = ?")
    .bind(role, groupId, userId)
    .run();
  if (!res.meta.changes) throw new ApiError("NOT_FOUND", "Membro non trovato.");
  return c.json({ ok: true });
});

/** Uscita dal gruppo (se stessi) o rimozione di un membro (solo admin). */
groupRoutes.delete("/:groupId/members/:userId", async (c) => {
  const me = c.get("user");
  const { groupId, userId } = c.req.param();
  const db = c.env.DB;
  if (userId === me.id) await requireMember(db, groupId, me.id);
  else await requireAdmin(db, groupId, me.id);

  const target = await db.prepare("SELECT role FROM group_members WHERE group_id = ? AND user_id = ?").bind(groupId, userId).first<{ role: Role }>();
  if (!target) throw new ApiError("NOT_FOUND", "Membro non trovato.");

  const remaining = await db.prepare("SELECT COUNT(*) AS n FROM group_members WHERE group_id = ? AND user_id <> ?")
    .bind(groupId, userId)
    .first<{ n: number }>();

  if (!remaining?.n) {
    // Ultimo membro: il gruppo viene eliminato (cascade su post, voti, ecc.).
    await db.prepare("DELETE FROM groups WHERE id = ?").bind(groupId).run();
    // Via anche le foto del gruppo su R2 (in background, non serve aspettare).
    c.executionCtx.waitUntil(deletePrefix(c.env.BUCKET, `posts/${groupId}/`));
    return c.json({ ok: true, groupDeleted: true });
  }

  const now = Date.now();
  const stmts: D1PreparedStatement[] = [
    db.prepare(
      `UPDATE posts SET vote_rev = vote_rev + 1
        WHERE group_id = ?2 AND status = 'open' AND id IN (SELECT post_id FROM votes WHERE user_id = ?1)`,
    ).bind(userId, groupId),
    // I suoi voti sui post ancora aperti non contano più.
    db.prepare(
      "DELETE FROM votes WHERE user_id = ?1 AND post_id IN (SELECT id FROM posts WHERE group_id = ?2 AND status = 'open')",
    ).bind(userId, groupId),
    // I post aperti che lo riguardano vengono annullati: non c'è più nessuno a cui assegnare l'aura.
    db.prepare(
      `UPDATE posts SET status = 'invalid', closed_at = ?3, result_voters = (SELECT COUNT(*) FROM votes v WHERE v.post_id = posts.id)
        WHERE group_id = ?1 AND target_user_id = ?2 AND status = 'open'`,
    ).bind(groupId, userId, now),
    db.prepare("DELETE FROM group_members WHERE group_id = ? AND user_id = ?").bind(groupId, userId),
    // L'aura è per gruppo: chi esce e poi rientra riparte da 0, quindi via anche lo storico.
    db.prepare("DELETE FROM aura_history WHERE group_id = ? AND user_id = ?").bind(groupId, userId),
  ];
  if (target.role === "admin") {
    // Se esce l'ultimo admin, diventa admin il membro più anziano.
    stmts.push(
      db.prepare(
        `UPDATE group_members SET role = 'admin'
          WHERE group_id = ?1
            AND NOT EXISTS (SELECT 1 FROM group_members WHERE group_id = ?1 AND role = 'admin')
            AND user_id = (SELECT user_id FROM group_members WHERE group_id = ?1 ORDER BY joined_at LIMIT 1)`,
      ).bind(groupId),
    );
  }
  await db.batch(stmts);
  return c.json({ ok: true, groupDeleted: false });
});

export const inviteRoutes = new Hono<AppEnv>();

inviteRoutes.get("/:code", async (c) => {
  // Contro chi prova codici a caso: massimo 20 tentativi ogni 15 minuti per utente.
  if (await hitLimit(c.env.DB, `invite:${c.get("user").id}`, 20, 15 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const code = parse(inviteCodeSchema, c.req.param("code"));
  const g = await c.env.DB.prepare(
    `SELECT g.id, g.name, g.description, g.emoji, g.image_key,
            (SELECT COUNT(*) FROM group_members x WHERE x.group_id = g.id) AS member_count,
            EXISTS (SELECT 1 FROM group_members x WHERE x.group_id = g.id AND x.user_id = ?2) AS already
       FROM groups g WHERE g.invite_code = ?1`,
  )
    .bind(code, c.get("user").id)
    .first<{ id: string; name: string; description: string; emoji: string; image_key: string | null; member_count: number; already: number }>();
  if (!g) throw new ApiError("NOT_FOUND", "Codice invito non valido o scaduto.");
  const preview: InvitePreview = {
    group: {
      id: g.id,
      name: g.name,
      description: g.description,
      emoji: g.emoji,
      imageUrl: g.image_key ? `/api/files/${g.image_key}` : null,
      memberCount: g.member_count,
    },
    alreadyMember: !!g.already,
  };
  return c.json(preview);
});

inviteRoutes.post("/:code/join", async (c) => {
  const me = c.get("user");
  // Contro chi prova codici a caso: massimo 20 tentativi ogni 15 minuti per utente.
  if (await hitLimit(c.env.DB, `invite:${c.get("user").id}`, 20, 15 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const code = parse(inviteCodeSchema, c.req.param("code"));
  const g = await c.env.DB.prepare("SELECT id FROM groups WHERE invite_code = ?").bind(code).first<{ id: string }>();
  if (!g) throw new ApiError("NOT_FOUND", "Codice invito non valido o scaduto.");
  await c.env.DB.prepare(
    "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?) ON CONFLICT DO NOTHING",
  )
    .bind(g.id, me.id, Date.now())
    .run();
  return c.json({ group: await loadGroup(c.env.DB, g.id, me.id) });
});
