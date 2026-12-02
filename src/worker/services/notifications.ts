import type { NotificationType } from "../../shared/types";

export interface NewNotification {
  userId: string;
  type: NotificationType;
  groupId: string | null;
  postId: string | null;
  actorId: string | null;
}

/** Statement di inserimento delle notifiche, da includere nello stesso db.batch() dell'evento. */
export function notificationStmts(db: D1Database, items: NewNotification[], now = Date.now()): D1PreparedStatement[] {
  return items.map((n) =>
    db
      .prepare(
        "INSERT INTO notifications (id, user_id, type, group_id, post_id, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(crypto.randomUUID(), n.userId, n.type, n.groupId, n.postId, n.actorId, now),
  );
}
