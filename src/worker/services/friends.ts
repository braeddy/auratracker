/** Amicizie: coppie (user_a < user_b) con stato «pending» o «accepted». */

export type FriendStatus = "none" | "friends" | "outgoing" | "incoming";

export const pair = (x: string, y: string): [string, string] => (x < y ? [x, y] : [y, x]);

/** SQL degli id degli amici (confermati) di ?1. */
export const FRIEND_IDS_SQL = `
  SELECT CASE WHEN f.user_a = ?1 THEN f.user_b ELSE f.user_a END
    FROM friendships f
   WHERE (f.user_a = ?1 OR f.user_b = ?1) AND f.status = 'accepted'`;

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
