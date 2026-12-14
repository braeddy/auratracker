/**
 * Il team di AuraTracker (dalla 2.8.0): gli admin della dashboard, ognuno con il suo account Telegram se collegato.
 *
 * Sta tutto in ADMIN_USERNAMES ("vars" di wrangler.jsonc): username dell'app separati da virgola, senza @,
 * e per chi ha Telegram "=" e lo username Telegram, per esempio "Brae=Braeddyy, simo=Simo7772, Pompiere".
 * Maiuscole e @ non contano. Chi scrive nel gruppo da un account Telegram collegato, per la bacheca è la sua persona
 * dell'app: stesso nome e stesso username, come se agisse dalla dashboard.
 *
 * Dalla 2.29.0 un admin può dare l'accesso dalla dashboard (colonna users.admin_at, migrazione 0026): quelli
 * entrano come gli altri, senza Telegram. Gli username di ADMIN_USERNAMES restano fissi: dalla dashboard non si tolgono.
 */
import type { AdminTeamMember } from "../../shared/types";
import type { Actor, TelegramUser } from "./kanban";
import { displayName } from "./kanban";

type TeamEnv = Env & { ADMIN_USERNAMES?: string };

export interface TeamLink {
  /** Username dell'app, minuscolo. */
  username: string;
  /** Username Telegram senza @, scritto come nell'elenco (si confronta senza maiuscole), o null se non collegato. */
  telegram: string | null;
}

const clean = (raw: string | undefined) => (raw ?? "").trim().replace(/^@/, "").toLowerCase();

export function teamLinks(env: TeamEnv): TeamLink[] {
  const seen = new Set<string>();
  const links: TeamLink[] = [];
  for (const part of (env.ADMIN_USERNAMES ?? "").split(",")) {
    const [app, tg] = part.split("=");
    const username = clean(app);
    if (!username || seen.has(username)) continue;
    seen.add(username);
    links.push({ username, telegram: (tg ?? "").trim().replace(/^@/, "") || null });
  }
  return links;
}

/** In ADMIN_USERNAMES (admin «fisso»). */
export function isFixedAdmin(env: TeamEnv, username: string): boolean {
  const u = username.toLowerCase();
  return teamLinks(env).some((l) => l.username === u);
}

/** Admin fisso o aggiunto dalla dashboard (dalla 2.29.0). */
export async function isAdmin(env: TeamEnv, db: D1Database, user: { id: string; username: string }): Promise<boolean> {
  if (isFixedAdmin(env, user.username)) return true;
  const row = await db.prepare("SELECT admin_at FROM users WHERE id = ?").bind(user.id).first<{ admin_at: number | null }>();
  return row?.admin_at != null;
}

/** "fixed" (ADMIN_USERNAMES), "added" (dalla dashboard) o null. */
export function adminKind(env: TeamEnv, username: string, adminAt: number | null): "fixed" | "added" | null {
  return isFixedAdmin(env, username) ? "fixed" : adminAt != null ? "added" : null;
}

/**
 * Le persone del team con il nome che hanno nell'app (null se lo username non è ancora iscritto): prima quelle di
 * ADMIN_USERNAMES, poi quelle aggiunte dalla dashboard (dalla 2.29.0, senza Telegram), dalla prima aggiunta.
 */
export async function teamMembers(env: TeamEnv, db: D1Database): Promise<AdminTeamMember[]> {
  const links = teamLinks(env);
  const { results } = await db
    .prepare(
      `SELECT username, display_name, admin_at FROM users
        WHERE lower(username) IN (SELECT value FROM json_each(?)) OR admin_at IS NOT NULL
        ORDER BY admin_at`,
    )
    .bind(JSON.stringify(links.map((l) => l.username)))
    .all<{ username: string; display_name: string; admin_at: number | null }>();
  const byName = new Map(results.map((r) => [r.username.toLowerCase(), r]));
  const fixed = links.map((l) => {
    const user = byName.get(l.username);
    return { username: user?.username ?? l.username, displayName: user?.display_name ?? null, telegram: l.telegram };
  });
  const fixedNames = new Set(links.map((l) => l.username));
  const added = results
    .filter((r) => r.admin_at != null && !fixedNames.has(r.username.toLowerCase()))
    .map((r) => ({ username: r.username, displayName: r.display_name, telegram: null }));
  return [...fixed, ...added];
}

/** Chi agisce dalla dashboard: il suo nome e il suo username nell'app. */
export function appActor(user: { username: string; displayName: string }): Actor {
  return { name: user.displayName, tgId: null, username: user.username };
}

/**
 * Chi agisce da Telegram. Se il suo @username è collegato a una persona del team (iscritta all'app),
 * compare col nome dell'app e il suo username; altrimenti col nome di Telegram, come prima.
 */
export async function telegramActor(env: TeamEnv, db: D1Database, from: TelegramUser | undefined): Promise<Actor> {
  const plain: Actor = { name: displayName(from), tgId: from?.id ?? null, username: null };
  const tg = clean(from?.username);
  if (!tg) return plain;
  const link = teamLinks(env).find((l) => l.telegram?.toLowerCase() === tg);
  if (!link) return plain;
  const user = await db.prepare("SELECT username, display_name FROM users WHERE username = ? COLLATE NOCASE").bind(link.username).first<{ username: string; display_name: string }>();
  return user ? { name: user.display_name, tgId: from?.id ?? null, username: user.username } : plain;
}

/** "@Brae", "brae", "@Braeddyy" o il nome dell'app → la persona del team (per /assegna). */
export function findMember(team: AdminTeamMember[], raw: string): AdminTeamMember | null {
  const q = clean(raw);
  if (!q) return null;
  return (
    team.find((m) => m.displayName !== null && (m.username.toLowerCase() === q || m.telegram?.toLowerCase() === q)) ??
    team.find((m) => m.displayName !== null && m.displayName.toLowerCase() === raw.trim().toLowerCase()) ??
    null
  );
}
