import type { AdminAction } from "../../shared/types";

/**
 * Diario delle azioni del team (dalla 2.33.0, tabella admin_actions): chi ha verificato o reso admin qualcuno,
 * sospeso o eliminato un account, deciso una segnalazione. Il nome di chi riceve l'azione si copia, così la riga
 * resta leggibile anche dopo l'eliminazione dell'account.
 */
export type AdminActionKind =
  | "verify"
  | "unverify"
  | "admin_add"
  | "admin_remove"
  | "suspend"
  | "unsuspend"
  | "delete_account"
  | "report_remove"
  | "report_dismiss"
  | "report_delete_account";

export function adminActionStatement(
  db: D1Database,
  admin: { id: string | null; name: string },
  action: AdminActionKind,
  target: { id: string; name: string } | null,
  detail = "",
  at = Date.now(),
) {
  return db
    .prepare("INSERT INTO admin_actions (at, admin_id, admin_name, action, target_user_id, target_name, detail) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(at, admin.id, admin.name, action, target?.id ?? null, target?.name ?? null, detail.slice(0, 300));
}

export async function logAdminAction(...args: Parameters<typeof adminActionStatement>) {
  await adminActionStatement(...args).run();
}

/** Le ultime azioni (dalla più recente); con `targetUserId` solo quelle su quella persona. */
export async function adminActionsData(db: D1Database, limit = 50, targetUserId?: string): Promise<AdminAction[]> {
  const { results } = await db
    .prepare(
      `SELECT a.id, a.at, a.admin_name, a.action, a.target_name, a.detail, u.username AS target_username
         FROM admin_actions a LEFT JOIN users u ON u.id = a.target_user_id
        ${targetUserId ? "WHERE a.target_user_id = ?2" : ""}
        ORDER BY a.at DESC, a.id DESC LIMIT ?1`,
    )
    .bind(Math.min(Math.max(limit, 1), 200), ...(targetUserId ? [targetUserId] : []))
    .all<{ id: number; at: number; admin_name: string; action: string; target_name: string | null; detail: string; target_username: string | null }>();
  return results.map((r) => ({
    id: r.id,
    at: r.at,
    adminName: r.admin_name,
    action: r.action,
    targetName: r.target_name,
    targetUsername: r.target_username,
    detail: r.detail,
  }));
}
