import type { UserPublic } from "../shared/types";

export interface SessionUser extends UserPublic {
  sessionId: string;
}

export interface AppEnv {
  Bindings: Env;
  Variables: { user: SessionUser };
}

export interface UserRow {
  id: string;
  username: string;
  display_name: string;
  avatar_key: string | null;
  /** Se la query la legge (dalla 2.29.0): non NULL = badge «verificato». */
  verified_at?: number | null;
}

export function toUserPublic(row: UserRow): UserPublic {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_key ? `/api/files/${row.avatar_key}` : null,
    ...(row.verified_at != null ? { verified: true } : {}),
  };
}
