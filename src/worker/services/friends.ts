/** Amicizie: coppie (user_a < user_b) con stato «pending» o «accepted». */

export type FriendStatus = "none" | "friends" | "outgoing" | "incoming";

export const pair = (x: string, y: string): [string, string] => (x < y ? [x, y] : [y, x]);

/** SQL degli id degli amici (confermati) dell'utente nel parametro indicato (es. "?1"). */
export const friendIdsSql = (param: string) => `
  SELECT CASE WHEN f.user_a = ${param} THEN f.user_b ELSE f.user_a END
    FROM friendships f
   WHERE (f.user_a = ${param} OR f.user_b = ${param}) AND f.status = 'accepted'`;

/** Amici di ?1. */
export const FRIEND_IDS_SQL = friendIdsSql("?1");

export async function friendStatus(db: D1Database, me: string, other: string): Promise<FriendStatus> {
  const [a, b] = pair(me, other);
  const row = await db
    .prepare("SELECT status, requested_by FROM friendships WHERE user_a = ? AND user_b = ?")
    .bind(a, b)
    .first<{ status: string; requested_by: string }>();
  if (!row) return "none";
  if (row.status === "accepted") return "friends";
  return row.requested_by === me ? "outgoing" : "incoming";
}

export async function areFriends(db: D1Database, x: string, y: string) {
  return (await friendStatus(db, x, y)) === "friends";
}

/** "mine" se `me` ha bloccato `other`, "theirs" se è stato bloccato da lui, altrimenti null. */
export async function blockDirection(db: D1Database, me: string, other: string): Promise<"mine" | "theirs" | null> {
  const row = await db
    .prepare("SELECT blocker_id FROM user_blocks WHERE (blocker_id = ?1 AND blocked_id = ?2) OR (blocker_id = ?2 AND blocked_id = ?1) ORDER BY blocker_id = ?1 DESC LIMIT 1")
    .bind(me, other)
    .first<{ blocker_id: string }>();
  return !row ? null : row.blocker_id === me ? "mine" : "theirs";
}
