import type { Role } from "../../shared/types";
import { ApiError } from "./errors";

export interface Membership {
  role: Role;
  joined_at: number;
}

/** Verifica che l'utente sia membro del gruppo; altrimenti 403 (senza rivelare se il gruppo esiste). */
export async function requireMember(db: D1Database, groupId: string, userId: string): Promise<Membership> {
  const m = await db
    .prepare("SELECT role, joined_at FROM group_members WHERE group_id = ? AND user_id = ?")
    .bind(groupId, userId)
    .first<Membership>();
  if (!m) throw new ApiError("NOT_MEMBER");
  return m;
}

export async function requireAdmin(db: D1Database, groupId: string, userId: string): Promise<Membership> {
  const m = await requireMember(db, groupId, userId);
  if (m.role !== "admin") throw new ApiError("FORBIDDEN", "Solo gli admin del gruppo possono farlo.");
  return m;
}

/** Conta dei post aperti del gruppo che aspettano il voto dell'utente (SQL riutilizzabile). */
export const PENDING_VOTES_SQL = `
  SELECT COUNT(*) FROM posts p
   WHERE p.group_id = gm.group_id
     AND p.status = 'open'
     AND p.closes_at > ?2
     AND p.target_user_id <> gm.user_id
     AND p.created_at >= gm.joined_at
     AND NOT EXISTS (SELECT 1 FROM votes v WHERE v.post_id = p.id AND v.user_id = gm.user_id)`;
