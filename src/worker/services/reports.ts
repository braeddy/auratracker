import { formatFull } from "../../shared/aura";
import { REPORT_REASONS, type ReportInput, type ReportReason } from "../../shared/schemas";
import type { AdminReport } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { toUserPublic, type UserRow } from "../types";
import { deleteAccount } from "./accountDelete";
import { logAdminAction } from "./adminLog";
import { replaceAvatar } from "./avatar";
import { removeContribution } from "./contributions";
import { blockDirection } from "./friends";
import { deletePost } from "./postDelete";
import { requireVisiblePost } from "./posts";
import { escapeHtml, sendTelegram } from "./telegram";
import { mediaTypeOfKey } from "./uploads";

/**
 * Segnalazioni (dalla 2.16.0; le chiedono Apple, regola 1.2, e Google per i contenuti degli utenti).
 * Chiunque può segnalare un post o un commento che vede, o una persona. Il team riceve subito un avviso su Telegram
 * e decide dalla dashboard admin: togliere il contenuto, eliminare l'account o lasciare tutto com'è.
 * Dalla 2.19.0 si segnala anche l'aura data da qualcuno su un post («vote»): nel database è una segnalazione della
 * persona (kind 'user', il CHECK della 0017 non si cambia) con `vote_post_id`; «Togli» le toglie quell'aura.
 */

const SNAPSHOT_MAX = 600;
const clip = (s: string) => (s.length > SNAPSHOT_MAX ? `${s.slice(0, SNAPSHOT_MAX - 1)}…` : s);

/** Crea la segnalazione (una sola aperta per persona e contenuto). Restituisce true se è nuova. */
export async function createReport(
  env: Env,
  meId: string,
  input: Required<Pick<ReportInput, "kind" | "targetId" | "reason">> & { note: string; postId?: string },
  waitUntil: (p: Promise<unknown>) => void,
): Promise<boolean> {
  const db = env.DB;
  let targetUserId: string;
  let snapshot: string;
  let what: string;
  let votePostId: string | null = null;

  if (input.kind === "vote") {
    if (!input.postId) throw new ApiError("VALIDATION", "Su quale post?");
    if (input.targetId === meId) throw new ApiError("VALIDATION", "Non puoi segnalare la tua aura.");
    const post = await requireVisiblePost(db, meId, input.postId);
    const row = await db
      .prepare(
        `SELECT v.value, u.display_name, u.username, p.body, t.display_name AS t_name
           FROM feed_votes v JOIN users u ON u.id = v.user_id JOIN feed_posts p ON p.id = v.post_id JOIN users t ON t.id = p.target_user_id
          WHERE v.post_id = ? AND v.user_id = ?`,
      )
      .bind(post.id, input.targetId)
      .first<{ value: string; display_name: string; username: string; body: string; t_name: string }>();
    if (!row || row.value === "0") throw new ApiError("NOT_FOUND", "Quest'aura non c'è più.");
    if ((await blockDirection(db, meId, input.targetId)) === "theirs") throw new ApiError("NOT_FOUND", "Utente non trovato.");
    targetUserId = input.targetId;
    votePostId = post.id;
    snapshot = clip(`${formatFull(row.value, true)} aura sul post su ${row.t_name}${row.body ? `: «${row.body}»` : ""}`);
    what = `l'aura data da ${row.display_name} (@${row.username}): ${formatFull(row.value, true)}`;
  } else if (input.kind === "post") {
    const post = await requireVisiblePost(db, meId, input.targetId);
    const row = await db
      .prepare("SELECT p.body, p.image_key, u.display_name, u.username FROM feed_posts p JOIN users u ON u.id = p.author_id WHERE p.id = ?")
      .bind(post.id)
      .first<{ body: string; image_key: string | null; display_name: string; username: string }>();
    targetUserId = post.author_id;
    snapshot = clip([row?.body ?? "", row?.image_key ? "[con foto o video]" : ""].filter(Boolean).join(" "));
    what = `il post di ${row?.display_name ?? "?"} (@${row?.username ?? "?"})`;
  } else if (input.kind === "comment") {
    const row = await db
      .prepare("SELECT c.post_id, c.author_id, c.body, u.display_name, u.username FROM feed_comments c JOIN users u ON u.id = c.author_id WHERE c.id = ?")
      .bind(input.targetId)
      .first<{ post_id: string; author_id: string; body: string; display_name: string; username: string }>();
    if (!row) throw new ApiError("NOT_FOUND", "Commento non trovato.");
    await requireVisiblePost(db, meId, row.post_id);
    if (row.author_id === meId) throw new ApiError("VALIDATION", "Non puoi segnalare un tuo commento.");
    targetUserId = row.author_id;
    snapshot = clip(row.body);
    what = `il commento di ${row.display_name} (@${row.username})`;
  } else {
    if (input.targetId === meId) throw new ApiError("VALIDATION", "Non puoi segnalare te stesso.");
    const row = await db.prepare("SELECT id, display_name, username FROM users WHERE id = ?").bind(input.targetId).first<{ id: string; display_name: string; username: string }>();
    // chi ti ha bloccato per te non esiste (come nel profilo)
    if (!row || (await blockDirection(db, meId, row.id)) === "theirs") throw new ApiError("NOT_FOUND", "Utente non trovato.");
    targetUserId = row.id;
    snapshot = clip(`${row.display_name} (@${row.username})`);
    what = `il profilo di ${row.display_name} (@${row.username})`;
  }

  const kind = input.kind === "vote" ? "user" : input.kind;
  const already = await db
    .prepare("SELECT 1 FROM reports WHERE reporter_id = ? AND kind = ? AND target_id = ? AND vote_post_id IS ? AND status = 'open'")
    .bind(meId, kind, input.targetId, votePostId)
    .first();
  if (already) return false;

  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO reports (id, reporter_id, kind, target_id, target_user_id, reason, note, snapshot, created_at, vote_post_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), meId, kind, input.targetId, targetUserId, input.reason, input.note, snapshot, now, votePostId)
    .run();

  // Avviso al team (se il bot è configurato): va guardata entro 24 ore, come dicono i termini d'uso.
  const reason = REPORT_REASONS[input.reason as ReportReason] ?? input.reason;
  const text =
    `🚩 <b>Nuova segnalazione</b>\n${escapeHtml(what)}\nMotivo: ${escapeHtml(reason)}` +
    (input.note ? `\nNota: ${escapeHtml(clip(input.note))}` : "") +
    (snapshot ? `\n\n<i>${escapeHtml(snapshot)}</i>` : "") +
    `\n\nDecidi dalla dashboard admin → Segnalazioni.`;
  waitUntil(sendTelegram(env, text).catch((err) => console.error("Telegram: avviso segnalazione fallito", err)));
  return true;
}

/**
 * Segnalazione aperta dal controllo automatico delle foto (dalla 2.36.0): senza `reporter_id`, con `media_key`. Per la
 * foto profilo è una segnalazione della persona e «Togli» toglie solo la foto. Una sola aperta per contenuto.
 */
export async function createAutoReport(
  env: Env,
  target: { kind: "post"; postId: string } | { kind: "avatar"; userId: string },
  photo: { key: string; reason: ReportReason; explicit: boolean },
  waitUntil: (p: Promise<unknown>) => void,
): Promise<boolean> {
  const db = env.DB;
  const row = await (target.kind === "post"
    ? db.prepare("SELECT p.body, u.id, u.display_name, u.username FROM feed_posts p JOIN users u ON u.id = p.author_id WHERE p.id = ?").bind(target.postId)
    : db.prepare("SELECT '' AS body, id, display_name, username FROM users WHERE id = ?").bind(target.userId)
  ).first<{ body: string; id: string; display_name: string; username: string }>();
  if (!row) return false;
  const kind = target.kind === "post" ? "post" : "user";
  const targetId = target.kind === "post" ? target.postId : target.userId;
  const snapshot = target.kind === "post" ? clip([row.body, "[con foto o video]"].filter(Boolean).join(" ")) : "[foto profilo]";
  const note = photo.explicit ? "Sembra esplicita: era già uscita quando il controllo ci è riuscito." : "Il controllo automatico non è sicuro: guardala tu.";
  // una sola istruzione: due controlli insieme sulla stessa foto non aprono due segnalazioni
  const done = await db
    .prepare(
      `INSERT INTO reports (id, reporter_id, kind, target_id, target_user_id, reason, note, snapshot, created_at, media_key)
       SELECT ?1, NULL, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
        WHERE NOT EXISTS (SELECT 1 FROM reports WHERE kind = ?2 AND target_id = ?3 AND media_key IS NOT NULL AND (?2 = 'post' OR media_key = ?9) AND status = 'open')`,
    )
    .bind(crypto.randomUUID(), kind, targetId, row.id, photo.reason, note, snapshot, Date.now(), photo.key)
    .run();
  if (!done.meta.changes) return false;
  const what = `${target.kind === "post" ? "una foto nel post" : "la foto profilo"} di ${row.display_name} (@${row.username})`;
  const text = `🤖 <b>Foto da controllare</b>\n${escapeHtml(what)}\nMotivo: ${escapeHtml(REPORT_REASONS[photo.reason])}\n${escapeHtml(note)}\n\nDecidi dalla dashboard admin → Segnalazioni.`;
  waitUntil(sendTelegram(env, text).catch((err) => console.error("Telegram: avviso foto fallito", err)));
  return true;
}

/** Vero se la foto sta in un post con una segnalazione aperta: il team la deve vedere anche se non è tra gli amici. */
export async function isReportedMedia(db: D1Database, key: string): Promise<boolean> {
  return !!(await db
    .prepare(
      `SELECT 1 FROM reports r WHERE r.status = 'open' AND r.kind = 'post' AND r.target_id IN (
         SELECT id FROM feed_posts WHERE image_key = ?1 UNION SELECT post_id FROM feed_post_media WHERE media_key = ?1)`,
    )
    .bind(key)
    .first());
}

interface ReportRow {
  id: string;
  media_key: string | null;
  post_media: string | null;
  kind: "post" | "comment" | "user";
  vote_post_id: string | null;
  vote_exists: number;
  target_id: string;
  reason: string;
  note: string;
  snapshot: string;
  status: AdminReport["status"];
  created_at: number;
  resolved_at: number | null;
  resolved_by: string | null;
  r_id: string | null;
  r_username: string | null;
  r_display_name: string | null;
  r_avatar_key: string | null;
  r_verified_at: number | null;
  t_id: string | null;
  t_username: string | null;
  t_display_name: string | null;
  t_avatar_key: string | null;
  t_verified_at: number | null;
  post_id: string | null;
  same_target: number;
}

const autoAvatar = (r: { kind: string; media_key: string | null }) => r.kind === "user" && r.media_key !== null;

/** Le segnalazioni aperte (dalla più vecchia) o quelle già decise (dalla più recente), al massimo 100. */
export async function listReports(db: D1Database, open: boolean): Promise<AdminReport[]> {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.kind, r.vote_post_id, r.media_key, r.target_id, r.reason, r.note, r.snapshot, r.status, r.created_at, r.resolved_at, r.resolved_by,
              ru.id AS r_id, ru.username AS r_username, ru.display_name AS r_display_name, ru.avatar_key AS r_avatar_key, ru.verified_at AS r_verified_at,
              tu.id AS t_id, tu.username AS t_username, tu.display_name AS t_display_name, tu.avatar_key AS t_avatar_key, tu.verified_at AS t_verified_at,
              CASE r.kind
                WHEN 'post' THEN (SELECT p.id FROM feed_posts p WHERE p.id = r.target_id)
                WHEN 'comment' THEN (SELECT c.post_id FROM feed_comments c WHERE c.id = r.target_id)
                ELSE (SELECT p.id FROM feed_posts p WHERE p.id = r.vote_post_id)
              END AS post_id,
              EXISTS (SELECT 1 FROM feed_votes v WHERE v.post_id = r.vote_post_id AND v.user_id = r.target_id AND v.value <> '0') AS vote_exists,
              CASE WHEN r.kind = 'post' AND r.status = 'open' THEN (
                SELECT json_group_array(k) FROM (
                  SELECT p.image_key AS k, 0 AS pos FROM feed_posts p WHERE p.id = r.target_id AND p.image_key IS NOT NULL
                  UNION ALL SELECT m.media_key, m.position FROM feed_post_media m WHERE m.post_id = r.target_id ORDER BY pos))
              END AS post_media,
              (SELECT COUNT(*) FROM reports o WHERE o.kind = r.kind AND o.target_id = r.target_id AND o.vote_post_id IS r.vote_post_id AND (o.kind = 'post' OR o.media_key IS r.media_key) AND o.status = 'open') AS same_target
         FROM reports r
         LEFT JOIN users ru ON ru.id = r.reporter_id
         LEFT JOIN users tu ON tu.id = r.target_user_id
        WHERE ${open ? "r.status = 'open'" : "r.status <> 'open'"}
        ORDER BY ${open ? "r.created_at ASC" : "r.resolved_at DESC"}
        LIMIT 100`,
    )
    .all<ReportRow>();
  const user = (id: string | null, username: string | null, name: string | null, avatar: string | null, verified: number | null) =>
    id ? toUserPublic({ id, username: username!, display_name: name!, avatar_key: avatar, verified_at: verified } satisfies UserRow) : null;
  return results.map((r) => ({
    id: r.id,
    kind: r.vote_post_id ? "vote" : r.kind,
    targetId: r.target_id,
    postId: r.post_id,
    exists: autoAvatar(r) ? r.t_avatar_key === r.media_key : r.vote_post_id ? r.vote_exists === 1 : r.kind === "user" ? r.t_id !== null : r.post_id !== null,
    reason: r.reason,
    reasonLabel: REPORT_REASONS[r.reason as ReportReason] ?? r.reason,
    note: r.note,
    snapshot: r.snapshot,
    status: r.status,
    createdAt: r.created_at,
    resolvedAt: r.resolved_at,
    resolvedBy: r.resolved_by,
    reporter: user(r.r_id, r.r_username, r.r_display_name, r.r_avatar_key, r.r_verified_at),
    targetUser: user(r.t_id, r.t_username, r.t_display_name, r.t_avatar_key, r.t_verified_at),
    sameTarget: r.same_target,
    auto: r.media_key !== null,
    media: (autoAvatar(r)
      ? r.status === "open" && r.t_avatar_key === r.media_key
        ? [r.media_key!]
        : []
      : (JSON.parse(r.post_media ?? "[]") as string[])
    ).map((k) => ({ url: `/api/files/${k}`, type: mediaTypeOfKey(k)! })),
  }));
}

export async function countOpenReports(db: D1Database): Promise<number> {
  return (await db.prepare("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'").first<number>("n")) ?? 0;
}

/**
 * Decide una segnalazione. «remove» toglie il post (con `deletePost`: l'aura torna com'era) o il commento;
 * «delete_account» elimina l'account di chi l'ha pubblicato (con `deleteAccount`); «dismiss» lascia tutto.
 * Tutte le segnalazioni aperte sullo stesso contenuto (o, eliminando l'account, sulla stessa persona) si chiudono insieme.
 */
export async function resolveReport(
  env: Env,
  reportId: string,
  action: "remove" | "delete_account" | "dismiss",
  admin: { id: string; displayName: string },
  waitUntil: (p: Promise<unknown>) => void,
) {
  const db = env.DB;
  const report = await db
    .prepare(
      `SELECT r.id, r.kind, r.target_id, r.target_user_id, r.vote_post_id, r.media_key, r.status, r.reason, u.username AS t_username, u.display_name AS t_display_name
         FROM reports r LEFT JOIN users u ON u.id = r.target_user_id WHERE r.id = ?`,
    )
    .bind(reportId)
    .first<{
      id: string;
      kind: "post" | "comment" | "user";
      target_id: string;
      target_user_id: string | null;
      vote_post_id: string | null;
      media_key: string | null;
      status: string;
      reason: string;
      t_username: string | null;
      t_display_name: string | null;
    }>();
  if (!report) throw new ApiError("NOT_FOUND", "Segnalazione non trovata.");
  const now = Date.now();

  if (action === "remove") {
    // l'aura data (dalla 2.19.0): si toglie come se la togliesse lui; se non c'è più, resta solo da chiudere
    if (report.vote_post_id) await removeContribution(db, report.vote_post_id, report.target_id, now);
    else if (report.kind === "post") await deletePost(env, report.target_id, waitUntil);
    else if (report.kind === "comment") await db.prepare("DELETE FROM feed_comments WHERE id = ?").bind(report.target_id).run();
    // la foto profilo segnalata dal controllo automatico: se intanto l'ha cambiata resta quella nuova
    else if (autoAvatar(report)) await replaceAvatar(env, report.target_id, null, { onlyIf: report.media_key! });
    else throw new ApiError("VALIDATION", "Una persona non si toglie: puoi eliminare il suo account o ignorare.");
  } else if (action === "delete_account") {
    if (!report.target_user_id) throw new ApiError("VALIDATION", "L'account non c'è più.");
    if (report.target_user_id === admin.id) throw new ApiError("VALIDATION", "Non puoi eliminare il tuo account da qui.");
    await deleteAccount(env, report.target_user_id, waitUntil);
  }

  // Nel diario del team (dalla 2.33.0), con il nome letto prima: eliminando l'account non c'è più.
  const KIND = { post: "Post", comment: "Commento", user: "Persona", vote: "Aura data" } as const;
  await logAdminAction(
    db,
    { id: admin.id, name: admin.displayName },
    action === "remove" ? "report_remove" : action === "dismiss" ? "report_dismiss" : "report_delete_account",
    report.target_user_id && report.t_username ? { id: report.target_user_id, name: `${report.t_display_name} (@${report.t_username})` } : null,
    `${autoAvatar(report) ? "Foto profilo" : KIND[report.vote_post_id ? "vote" : report.kind]}: ${REPORT_REASONS[report.reason as ReportReason] ?? report.reason}`,
    now,
  );

  const status = action === "dismiss" ? "dismissed" : "removed";
  await db
    .prepare(
      `UPDATE reports SET status = ?1, resolved_at = ?2, resolved_by = ?3
        WHERE status = 'open' AND (id = ?4 OR (kind = ?5 AND target_id = ?6 AND vote_post_id IS ?7 AND (kind = 'post' OR media_key IS ?8)) ${action === "delete_account" ? "OR target_user_id = ?9" : ""})`,
    )
    .bind(status, now, admin.displayName, report.id, report.kind, report.target_id, report.vote_post_id, report.media_key, ...(action === "delete_account" ? [report.target_user_id] : []))
    .run();
}
