/**
 * Bacheca del team di sviluppo nel bot Telegram (dalla 2.3.0, migrazione 0013).
 *
 * Tre colonne (Da fare, In corso, Fatto), una sola bacheca per tutte le chat autorizzate.
 * Chi ci lavora è il nome Telegram di chi preme «Prendo io» o scrive /prendo: nessuno deve essere iscritto all'app.
 * Ogni attività ha una scheda con i pulsanti (callback_data "k:<azione>:<id>"); premendoli la scheda si aggiorna.
 */
import { escapeHtml, formatDate } from "./telegram";

const DAY = 24 * 60 * 60 * 1000;
/** Le attività finite restano sulla bacheca per 7 giorni, poi solo nel database. */
export const DONE_VISIBLE_FOR = 7 * DAY;
export const TITLE_MAX = 200;

export type TaskStatus = "todo" | "doing" | "done";

export interface KanbanTask {
  id: number;
  title: string;
  status: TaskStatus;
  assignee_name: string | null;
  assignee_tg_id: number | null;
  created_by_name: string;
  created_at: number;
  updated_at: number;
  done_at: number | null;
}

export interface InlineButton {
  text: string;
  callback_data: string;
}
export type InlineKeyboard = InlineButton[][];

/** Una risposta del bot: testo HTML ed eventuali pulsanti sotto. */
export interface BotReply {
  text: string;
  keyboard?: InlineKeyboard;
}

export interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

/** Il nome con cui una persona compare sulla bacheca: il nome di Telegram, altrimenti l'@username. */
export function displayName(user: TelegramUser | undefined): string {
  const name = user?.first_name?.trim();
  if (name) return name;
  if (user?.username) return `@${user.username}`;
  return "Qualcuno";
}

const COLUMNS: Record<TaskStatus, { icon: string; label: string }> = {
  todo: { icon: "📋", label: "Da fare" },
  doing: { icon: "🔨", label: "In corso" },
  done: { icon: "✅", label: "Fatto" },
};

/** Legge il numero dell'attività: "7", "#7", "/a7". */
export function parseTaskId(raw: string | undefined): number | null {
  const m = /^(?:#|\/a)?(\d{1,9})$/i.exec((raw ?? "").trim());
  return m ? Number(m[1]) : null;
}

async function getTask(db: D1Database, id: number): Promise<KanbanTask | null> {
  return db.prepare("SELECT * FROM kanban_tasks WHERE id = ? AND deleted_at IS NULL").bind(id).first<KanbanTask>();
}

// ---------------------------------------------------------------------------
// Testi
// ---------------------------------------------------------------------------

function taskLine(t: KanbanTask): string {
  const who = t.assignee_name ? ` · <i>${escapeHtml(t.assignee_name)}</i>` : "";
  return `/a${t.id} ${escapeHtml(t.title)}${who}`;
}

/** La scheda di un'attività, con i pulsanti giusti per la sua colonna. */
export function taskCard(t: KanbanTask): BotReply {
  const col = COLUMNS[t.status];
  let text = `${col.icon} <b>#${t.id} · ${escapeHtml(t.title)}</b>\n${col.label}`;
  if (t.assignee_name) text += ` · ${escapeHtml(t.assignee_name)}`;
  text += `\n<i>Aggiunta da ${escapeHtml(t.created_by_name)} il ${formatDate(t.created_at)}`;
  if (t.status === "done" && t.done_at) text += `, finita il ${formatDate(t.done_at)}`;
  text += "</i>";
  const b = (label: string, action: string) => ({ text: label, callback_data: `k:${action}:${t.id}` });
  const keyboard: InlineKeyboard =
    t.status === "todo"
      ? [[b("🙋 Prendo io", "take"), b("✅ Fatto", "done")]]
      : t.status === "doing"
        ? [[b("✅ Fatto", "done"), b("↩️ Lascia", "drop")], [b("🙋 Prendo io", "take")]]
        : [[b("↩️ Riapri", "reopen")]];
  return { text, keyboard };
}

export async function buildBoard(db: D1Database, now = Date.now()): Promise<string> {
  const { results } = await db
    .prepare(
      `SELECT * FROM kanban_tasks
       WHERE deleted_at IS NULL AND (status != 'done' OR done_at > ?)
       ORDER BY CASE status WHEN 'doing' THEN 0 WHEN 'todo' THEN 1 ELSE 2 END, id`,
    )
    .bind(now - DONE_VISIBLE_FOR)
    .all<KanbanTask>();
  const sections = (["todo", "doing", "done"] as const).map((status) => {
    const tasks = results.filter((t) => t.status === status);
    const col = COLUMNS[status];
    const title = status === "done" ? `${col.label} negli ultimi 7 giorni` : col.label;
    const body = tasks.length ? tasks.map(taskLine).join("\n") : "<i>niente</i>";
    return `${col.icon} <b>${title}</b> (${tasks.length})\n${body}`;
  });
  return `🗂 <b>Bacheca del team</b>\n\n${sections.join("\n\n")}\n\nTocca /a<i>numero</i> per i pulsanti · nuova attività: /nuovo <i>testo</i>`;
}

/** Una riga per il riepilogo del mattino; null se la bacheca è vuota. */
export async function boardSummaryLine(db: D1Database): Promise<string | null> {
  const row = await db
    .prepare(
      `SELECT SUM(status = 'todo') AS todo, SUM(status = 'doing') AS doing
       FROM kanban_tasks WHERE deleted_at IS NULL AND status != 'done'`,
    )
    .first<{ todo: number | null; doing: number | null }>();
  const todo = row?.todo ?? 0;
  const doing = row?.doing ?? 0;
  if (!todo && !doing) return null;
  return `🗂 <b>Bacheca:</b> ${todo} da fare, ${doing} in corso (/bacheca)`;
}

// ---------------------------------------------------------------------------
// Azioni
// ---------------------------------------------------------------------------

export type TaskAction = "take" | "done" | "drop" | "reopen";

/** Sposta un'attività. Restituisce l'attività aggiornata, o null se non esiste (o è stata eliminata). */
export async function applyAction(db: D1Database, id: number, action: TaskAction, user: TelegramUser | undefined, now = Date.now()) {
  const name = displayName(user);
  const tgId = user?.id ?? null;
  const sql: Record<TaskAction, D1PreparedStatement> = {
    take: db
      .prepare("UPDATE kanban_tasks SET status = 'doing', assignee_name = ?2, assignee_tg_id = ?3, done_at = NULL, updated_at = ?4 WHERE id = ?1 AND deleted_at IS NULL")
      .bind(id, name, tgId, now),
    // Chi segna «Fatto» un'attività senza nome diventa chi l'ha fatta.
    done: db
      .prepare(
        `UPDATE kanban_tasks SET status = 'done', done_at = ?4, updated_at = ?4,
           assignee_name = COALESCE(assignee_name, ?2), assignee_tg_id = CASE WHEN assignee_name IS NULL THEN ?3 ELSE assignee_tg_id END
         WHERE id = ?1 AND deleted_at IS NULL`,
      )
      .bind(id, name, tgId, now),
    drop: db
      .prepare("UPDATE kanban_tasks SET status = 'todo', assignee_name = NULL, assignee_tg_id = NULL, done_at = NULL, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL")
      .bind(id, now),
    reopen: db
      .prepare("UPDATE kanban_tasks SET status = 'todo', assignee_name = NULL, assignee_tg_id = NULL, done_at = NULL, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL")
      .bind(id, now),
  };
  const res = await sql[action].run();
  if (!res.meta.changes) return null;
  return getTask(db, id);
}

const TOASTS: Record<TaskAction, (t: KanbanTask) => string> = {
  take: (t) => `#${t.id} è tua 🔨`,
  done: (t) => `#${t.id} fatta ✅`,
  drop: (t) => `#${t.id} torna in «Da fare»`,
  reopen: (t) => `#${t.id} riaperta`,
};

const NOT_FOUND = "Attività non trovata (forse è stata eliminata). Le attività sono su /bacheca.";

/**
 * I comandi della bacheca. Restituisce null se il comando non è suo.
 * /a7 (tocco su una riga della bacheca) mostra la scheda con i pulsanti.
 */
export async function handleKanbanCommand(
  db: D1Database,
  command: string,
  arg: string,
  user: TelegramUser | undefined,
  now = Date.now(),
): Promise<BotReply | null> {
  const card = /^\/a(\d{1,9})$/.exec(command);
  if (card) {
    const t = await getTask(db, Number(card[1]));
    return t ? taskCard(t) : { text: NOT_FOUND };
  }

  switch (command) {
    case "/bacheca":
    case "/kanban":
      return { text: await buildBoard(db, now) };

    case "/nuovo": {
      const title = arg.replace(/\s+/g, " ").trim();
      if (!title) return { text: "Scrivi l'attività dopo il comando, per esempio:\n<code>/nuovo Sistemare il login su Android</code>" };
      if (title.length > TITLE_MAX) return { text: `Al massimo ${TITLE_MAX} caratteri (questa ne ha ${title.length}).` };
      const row = await db
        .prepare("INSERT INTO kanban_tasks (title, created_by_name, created_at, updated_at) VALUES (?1, ?2, ?3, ?3) RETURNING *")
        .bind(title, displayName(user), now)
        .first<KanbanTask>();
      return taskCard(row!);
    }

    case "/prendo":
    case "/fatto":
    case "/lascio": {
      const id = parseTaskId(arg);
      if (id === null) return { text: `Scrivi il numero dell'attività, per esempio <code>${command} 7</code>. I numeri sono su /bacheca.` };
      const action: TaskAction = command === "/prendo" ? "take" : command === "/fatto" ? "done" : "drop";
      const t = await applyAction(db, id, action, user, now);
      return t ? taskCard(t) : { text: NOT_FOUND };
    }

    case "/assegna": {
      const [rawId, ...rest] = arg.split(/\s+/);
      const id = parseTaskId(rawId);
      const name = rest.join(" ").trim();
      if (id === null || !name) return { text: "Scrivi il numero e a chi, per esempio <code>/assegna 7 @marco</code>." };
      if (name.length > 64) return { text: "Nome troppo lungo." };
      const res = await db
        .prepare("UPDATE kanban_tasks SET status = 'doing', assignee_name = ?2, assignee_tg_id = NULL, done_at = NULL, updated_at = ?3 WHERE id = ?1 AND deleted_at IS NULL")
        .bind(id, name, now)
        .run();
      const t = res.meta.changes ? await getTask(db, id) : null;
      return t ? taskCard(t) : { text: NOT_FOUND };
    }

    case "/elimina": {
      const id = parseTaskId(arg);
      if (id === null) return { text: "Scrivi il numero dell'attività, per esempio <code>/elimina 7</code>." };
      const t = await getTask(db, id);
      if (!t) return { text: NOT_FOUND };
      await db.prepare("UPDATE kanban_tasks SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1").bind(id, now).run();
      return { text: `🗑 Eliminata: #${t.id} · ${escapeHtml(t.title)}` };
    }

    default:
      return null;
  }
}

/** Il tocco su un pulsante di una scheda. Restituisce il messaggio breve da mostrare e la scheda aggiornata. */
export async function handleKanbanButton(
  db: D1Database,
  data: string,
  user: TelegramUser | undefined,
  now = Date.now(),
): Promise<{ toast: string; card?: BotReply }> {
  const m = /^k:(take|done|drop|reopen):(\d{1,9})$/.exec(data);
  if (!m) return { toast: "Pulsante non valido." };
  const action = m[1] as TaskAction;
  const t = await applyAction(db, Number(m[2]), action, user, now);
  if (!t) return { toast: "Attività non trovata: forse è stata eliminata.", card: { text: `🗑 #${m[2]} non c'è più. Le attività sono su /bacheca.` } };
  return { toast: TOASTS[action](t), card: taskCard(t) };
}
