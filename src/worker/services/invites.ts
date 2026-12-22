import type { InviteInfo } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { toUserPublic, type UserRow } from "../types";
import { blockDirection, friendStatus } from "./friends";

/** Senza i caratteri che si confondono (0 o, 1 i l): il codice si può anche dettare. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const CODE_RE = /^[a-z0-9]{8}$/;

function newCode(): string {
  let out = "";
  // oltre il multiplo di ALPHABET.length si scarta, così ogni carattere ha la stessa probabilità
  const limit = 256 - (256 % ALPHABET.length);
  while (out.length < 8) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < limit && out.length < 8) out += ALPHABET[b % ALPHABET.length];
  }
  return out;
}

/** Il codice del tuo link d'invito (dalla 2.36.0): creato la prima volta, poi sempre lo stesso. */
export async function myInviteCode(db: D1Database, userId: string): Promise<string> {
  const read = () => db.prepare("SELECT invite_code FROM users WHERE id = ?").bind(userId).first<{ invite_code: string | null }>();
  const saved = (await read())?.invite_code;
  if (saved) return saved;
  for (let i = 0; i < 3; i++) {
    // IS NULL: due richieste insieme non si sovrascrivono; OR IGNORE: codice già di un altro, se ne prova uno nuovo
    await db.prepare("UPDATE OR IGNORE users SET invite_code = ? WHERE id = ? AND invite_code IS NULL").bind(newCode(), userId).run();
    const code = (await read())?.invite_code;
    if (code) return code;
  }
  throw new Error("Codice d'invito non creato");
}

/**
 * Chi ti ha invitato. Chi non ha fatto l'accesso vede solo nome e username (le foto si vedono solo da dentro);
 * chi l'ha fatto anche la foto e il rapporto con quella persona. Con un blocco, da una parte o dall'altra, il link non vale.
 */
export async function inviteInfo(db: D1Database, rawCode: string, viewerId: string | null): Promise<InviteInfo> {
  const gone = () => new ApiError("NOT_FOUND", "Questo invito non è più valido.");
  const code = rawCode.toLowerCase();
  if (!CODE_RE.test(code)) throw gone();
  const row = await db
    .prepare("SELECT id, username, display_name, avatar_key, verified_at FROM users WHERE invite_code = ? AND suspended_at IS NULL")
    .bind(code)
    .first<UserRow>();
  if (!row) throw gone();
  const user = toUserPublic(row);
  if (!viewerId) return { user: { ...user, avatarUrl: null }, friendship: null };
  if (viewerId === row.id) return { user, friendship: "self" };
  if (await blockDirection(db, viewerId, row.id)) throw gone();
  return { user, friendship: await friendStatus(db, viewerId, row.id) };
}
