/**
 * Bacheca del team di sviluppo nel bot Telegram (dalla 2.3.0, migrazione 0013).
 *
 * Tre colonne (Da fare, In corso, Fatto), una sola bacheca per tutte le chat autorizzate.
 * Chi ci lavora è il nome Telegram di chi preme «Prendo io» o scrive /prendo: nessuno deve essere iscritto all'app.
 * Ogni attività ha una scheda con i pulsanti (callback_data "k:<azione>:<id>"); premendoli la scheda si aggiorna.
 * Dalla 2.6.0 (migrazione 0014) ogni attività ha una priorità (urgente, alta, normale, bassa) ed etichette:
 * alcune pronte (bug, funzione, design, idea), le altre le crea il team con /etichette nuova.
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
  priority: number;
}

export interface KanbanLabel {
  id: number;
  name: string;
  emoji: string;
}

// ---------------------------------------------------------------------------
// Priorità
// ---------------------------------------------------------------------------

/** Indice = valore salvato in kanban_tasks.priority (0 la più alta). */
export const PRIORITIES = [
  { icon: "🔴", label: "Urgente", words: ["urgente", "urgentissima"] },
  { icon: "🟠", label: "Alta", words: ["alta", "importante"] },
  { icon: "⚪", label: "Normale", words: ["normale", "media"] },
  { icon: "🔵", label: "Bassa", words: ["bassa", "poi"] },
] as const;
export const DEFAULT_PRIORITY = 2;

/** "alta", "!alta", "Urgente" → indice; null se non è una priorità. */
export function parsePriority(raw: string | undefined): number | null {
  const word = (raw ?? "").trim().replace(/^!/, "").toLowerCase();
  const i = PRIORITIES.findIndex((p) => (p.words as readonly string[]).includes(word));
  return i === -1 ? null : i;
}

function priorityOf(t: Pick<KanbanTask, "priority">) {
  return PRIORITIES[t.priority] ?? PRIORITIES[DEFAULT_PRIORITY];
}

// ---------------------------------------------------------------------------
// Etichette
// ---------------------------------------------------------------------------

export const LABEL_NAME_MAX = 24;
export const LABELS_MAX = 30;

/** "#Bug" → "bug"; null se non è un nome valido (una parola: lettere, numeri, - e _). */
export function normalizeLabelName(raw: string | undefined): string | null {
  const name = (raw ?? "").trim().replace(/^#/, "").toLowerCase();
  if (!name || name.length > LABEL_NAME_MAX) return null;
  return /^[\p{L}\p{N}_-]+$/u.test(name) ? name : null;
}

export async function listLabels(db: D1Database): Promise<KanbanLabel[]> {
  const { results } = await db.prepare("SELECT id, name, emoji FROM kanban_labels WHERE deleted_at IS NULL ORDER BY name").all<KanbanLabel>();
  return results;
}

async function findLabel(db: D1Database, name: string): Promise<KanbanLabel | null> {
  return db.prepare("SELECT id, name, emoji FROM kanban_labels WHERE name = ? AND deleted_at IS NULL").bind(name).first<KanbanLabel>();
}

/** Le etichette di più attività insieme (etichette eliminate escluse). */
async function labelsOf(db: D1Database, taskIds: number[]): Promise<Map<number, KanbanLabel[]>> {
  const map = new Map<number, KanbanLabel[]>();
  if (!taskIds.length) return map;
  const { results } = await db
    .prepare(
      `SELECT tl.task_id, l.id, l.name, l.emoji FROM kanban_task_labels tl
         JOIN kanban_labels l ON l.id = tl.label_id AND l.deleted_at IS NULL
        WHERE tl.task_id IN (SELECT value FROM json_each(?)) ORDER BY l.name`,
    )
    .bind(JSON.stringify(taskIds))
    .all<KanbanLabel & { task_id: number }>();
  for (const { task_id, ...label } of results) map.set(task_id, [...(map.get(task_id) ?? []), label]);
  return map;
}

const labelTag = (l: KanbanLabel) => `${escapeHtml(l.emoji)} ${escapeHtml(l.name)}`;

/** Aggiunge l'etichetta se manca, la toglie se c'è. Restituisce true se ora c'è. */
async function toggleLabel(db: D1Database, taskId: number, labelId: number): Promise<boolean> {
  const removed = await db.prepare("DELETE FROM kanban_task_labels WHERE task_id = ? AND label_id = ?").bind(taskId, labelId).run();
  if (removed.meta.changes) return false;
  await db.prepare("INSERT OR IGNORE INTO kanban_task_labels (task_id, label_id) VALUES (?, ?)").bind(taskId, labelId).run();
  return true;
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

function taskLine(t: KanbanTask, labels: KanbanLabel[] = []): string {
  // La priorità normale non ha simbolo, per non riempire la bacheca di pallini bianchi.
  const prio = t.priority === DEFAULT_PRIORITY ? "" : `${priorityOf(t).icon} `;
  const tags = labels.length ? ` ${labels.map((l) => `#${escapeHtml(l.name)}`).join(" ")}` : "";
  const who = t.assignee_name ? ` · <i>${escapeHtml(t.assignee_name)}</i>` : "";
  return `/a${t.id} ${prio}${escapeHtml(t.title)}${tags}${who}`;
}

function cardText(t: KanbanTask, labels: KanbanLabel[]): string {
  const col = COLUMNS[t.status];
  const prio = priorityOf(t);
  let text = `${col.icon} <b>#${t.id} · ${escapeHtml(t.title)}</b>\n${col.label}`;
  if (t.assignee_name) text += ` · ${escapeHtml(t.assignee_name)}`;
  text += `\nPriorità: ${prio.icon} ${prio.label}`;
  if (labels.length) text += `\nEtichette: ${labels.map(labelTag).join(", ")}`;
  text += `\n<i>Aggiunta da ${escapeHtml(t.created_by_name)} il ${formatDate(t.created_at)}`;
  if (t.status === "done" && t.done_at) text += `, finita il ${formatDate(t.done_at)}`;
  text += "</i>";
  return text;
}

const button = (t: KanbanTask, label: string, action: string) => ({ text: label, callback_data: `k:${action}:${t.id}` });

/** La scheda di un'attività, con i pulsanti giusti per la sua colonna. */
export function taskCard(t: KanbanTask, labels: KanbanLabel[] = []): BotReply {
  const b = (label: string, action: string) => button(t, label, action);
  const keyboard: InlineKeyboard =
    t.status === "todo"
      ? [[b("🙋 Prendo io", "take"), b("✅ Fatto", "done")]]
      : t.status === "doing"
        ? [[b("✅ Fatto", "done"), b("↩️ Lascia", "drop")], [b("🙋 Prendo io", "take")]]
        : [[b("↩️ Riapri", "reopen")]];
  keyboard.push([b("⚡ Priorità", "prio"), b("🏷 Etichette", "lab")]);
  return { text: cardText(t, labels), keyboard };
}

/** La scheda con le etichette lette dal database. */
async function cardFor(db: D1Database, t: KanbanTask): Promise<BotReply> {
  return taskCard(t, (await labelsOf(db, [t.id])).get(t.id) ?? []);
}

/** La scheda con i quattro livelli di priorità al posto dei pulsanti (quello attuale ha la spunta). */
async function priorityMenu(db: D1Database, t: KanbanTask): Promise<BotReply> {
  const labels = (await labelsOf(db, [t.id])).get(t.id) ?? [];
  const levels = PRIORITIES.map((p, i) => button(t, `${i === t.priority ? "✓ " : ""}${p.icon} ${p.label}`, `p${i}`));
  return {
    text: `${cardText(t, labels)}\n\n<b>Scegli la priorità</b>`,
    keyboard: [levels.slice(0, 2), levels.slice(2), [button(t, "↩️ Indietro", "back")]],
  };
}

/** La scheda con tutte le etichette da accendere o spegnere (quelle dell'attività hanno la spunta). */
async function labelsMenu(db: D1Database, t: KanbanTask): Promise<BotReply> {
  const [all, mine] = await Promise.all([listLabels(db), labelsOf(db, [t.id])]);
  const own = mine.get(t.id) ?? [];
  const ownIds = new Set(own.map((l) => l.id));
  const buttons = all.map((l) => button(t, `${ownIds.has(l.id) ? "✓ " : ""}${l.emoji} ${l.name}`, `l${l.id}`));
  const keyboard: InlineKeyboard = [];
  for (let i = 0; i < buttons.length; i += 3) keyboard.push(buttons.slice(i, i + 3));
  keyboard.push([button(t, "↩️ Fatto", "back")]);
  const hint = all.length ? "Tocca per mettere o togliere" : "Ancora nessuna etichetta";
  return {
    text: `${cardText(t, own)}\n\n<b>Etichette</b> · ${hint}. Nuova: <code>/etichette nuova nome</code>`,
    keyboard,
  };
}

/**
 * La bacheca, con le attività di ogni colonna dalla più urgente.
 * `filter` (facoltativo): "#bug" o "bug" per un'etichetta, "!alta" o "alta" per una priorità; più filtri insieme valgono tutti.
 */
export async function buildBoard(db: D1Database, now = Date.now(), filter = ""): Promise<string> {
  let labelFilter: KanbanLabel | null = null;
  let prioFilter: number | null = null;
  for (const token of filter.split(/\s+/).filter(Boolean)) {
    const prio = token.startsWith("#") ? null : parsePriority(token);
    if (prio !== null) {
      prioFilter = prio;
      continue;
    }
    const name = normalizeLabelName(token);
    const label = name ? await findLabel(db, name) : null;
    if (!label) return `Non conosco «${escapeHtml(token)}»: filtra per etichetta (es. <code>/bacheca #bug</code>, elenco su /etichette) o priorità (<code>/bacheca urgente</code>).`;
    labelFilter = label;
  }
  const { results } = await db
    .prepare(
      `SELECT * FROM kanban_tasks t
       WHERE deleted_at IS NULL AND (status != 'done' OR done_at > ?1)
         AND (?2 IS NULL OR priority = ?2)
         AND (?3 IS NULL OR EXISTS (SELECT 1 FROM kanban_task_labels tl WHERE tl.task_id = t.id AND tl.label_id = ?3))
       ORDER BY CASE status WHEN 'doing' THEN 0 WHEN 'todo' THEN 1 ELSE 2 END, priority, id`,
    )
    .bind(now - DONE_VISIBLE_FOR, prioFilter, labelFilter?.id ?? null)
    .all<KanbanTask>();
  const labels = await labelsOf(db, results.map((t) => t.id));
  const sections = (["todo", "doing", "done"] as const).map((status) => {
    const tasks = results.filter((t) => t.status === status);
    const col = COLUMNS[status];
    const title = status === "done" ? `${col.label} negli ultimi 7 giorni` : col.label;
    const body = tasks.length ? tasks.map((t) => taskLine(t, labels.get(t.id))).join("\n") : "<i>niente</i>";
    return `${col.icon} <b>${title}</b> (${tasks.length})\n${body}`;
  });
  const filters = [
    prioFilter !== null ? `${PRIORITIES[prioFilter]!.icon} ${PRIORITIES[prioFilter]!.label}` : null,
    labelFilter ? labelTag(labelFilter) : null,
  ].filter(Boolean);
  const heading = filters.length ? `🗂 <b>Bacheca del team</b> · solo ${filters.join(" e ")} (tutto: /bacheca)` : "🗂 <b>Bacheca del team</b>";
  return `${heading}\n\n${sections.join("\n\n")}\n\nTocca /a<i>numero</i> per i pulsanti · nuova attività: /nuovo <i>testo #etichetta !priorità</i>`;
}

/** Elenco delle etichette con quante attività aperte le usano. */
async function buildLabelList(db: D1Database): Promise<string> {
  const { results } = await db
    .prepare(
      `SELECT l.id, l.name, l.emoji, COUNT(t.id) AS open FROM kanban_labels l
         LEFT JOIN kanban_task_labels tl ON tl.label_id = l.id
         LEFT JOIN kanban_tasks t ON t.id = tl.task_id AND t.deleted_at IS NULL AND t.status != 'done'
        WHERE l.deleted_at IS NULL GROUP BY l.id ORDER BY l.name`,
    )
    .all<KanbanLabel & { open: number }>();
  const list = results.length
    ? results.map((l) => `${labelTag(l)} · ${l.open === 1 ? "1 aperta" : `${l.open} aperte`}`).join("\n")
    : "<i>nessuna</i>";
  return [
    `🏷 <b>Etichette</b>`,
    list,
    "",
    "Nuova: <code>/etichette nuova nome 🚀</code> (l'emoji è facoltativa)",
    "Elimina: <code>/etichette elimina nome</code>",
    "Su un'attività: <code>/etichetta 7 bug</code> (di nuovo per toglierla) o il pulsante 🏷 sulla scheda",
    "Solo un'etichetta: <code>/bacheca #bug</code>",
  ].join("\n");
}

async function createLabel(db: D1Database, rawName: string | undefined, rawEmoji: string | undefined, user: TelegramUser | undefined, now: number): Promise<string> {
  const name = normalizeLabelName(rawName);
  if (!name) {
    return `Il nome è una parola sola (lettere, numeri, - e _), al massimo ${LABEL_NAME_MAX} caratteri. Per esempio <code>/etichette nuova android 🤖</code>.`;
  }
  if (parsePriority(name) !== null) return `«${escapeHtml(name)}» è già una priorità: scegli un altro nome.`;
  const emoji = (rawEmoji ?? "").trim();
  if (emoji && (emoji.length > 16 || !/\p{Extended_Pictographic}/u.test(emoji))) return "Dopo il nome puoi mettere solo un'emoji, per esempio <code>/etichette nuova android 🤖</code>.";
  if (await findLabel(db, name)) return `L'etichetta #${escapeHtml(name)} c'è già.`;
  const count = (await db.prepare("SELECT COUNT(*) AS n FROM kanban_labels WHERE deleted_at IS NULL").first<{ n: number }>())?.n ?? 0;
  if (count >= LABELS_MAX) return `Ci sono già ${LABELS_MAX} etichette: eliminane qualcuna con <code>/etichette elimina nome</code>.`;
  try {
    await db
      .prepare("INSERT INTO kanban_labels (name, emoji, created_by_name, created_at) VALUES (?, ?, ?, ?)")
      .bind(name, emoji || "🏷", displayName(user), now)
      .run();
  } catch (err) {
    if (String(err).includes("UNIQUE")) return `L'etichetta #${escapeHtml(name)} c'è già.`;
    throw err;
  }
  return `🏷 Creata ${escapeHtml(emoji || "🏷")} <b>${escapeHtml(name)}</b>. Usala con <code>/nuovo testo #${escapeHtml(name)}</code> o col pulsante 🏷 sulle schede.`;
}

async function deleteLabel(db: D1Database, rawName: string | undefined, now: number): Promise<string> {
  const name = normalizeLabelName(rawName);
  const label = name ? await findLabel(db, name) : null;
  if (!label) return "Etichetta non trovata. L'elenco è su /etichette.";
  await db.prepare("UPDATE kanban_labels SET deleted_at = ? WHERE id = ?").bind(now, label.id).run();
  return `🗑 Eliminata l'etichetta ${labelTag(label)}: sparisce da tutte le attività.`;
}

/** Una riga per il riepilogo del mattino; null se la bacheca è vuota. */
export async function boardSummaryLine(db: D1Database): Promise<string | null> {
  const row = await db
    .prepare(
      `SELECT SUM(status = 'todo') AS todo, SUM(status = 'doing') AS doing, SUM(priority = 0) AS urgent
       FROM kanban_tasks WHERE deleted_at IS NULL AND status != 'done'`,
    )
    .first<{ todo: number | null; doing: number | null; urgent: number | null }>();
  const todo = row?.todo ?? 0;
  const doing = row?.doing ?? 0;
  const urgent = row?.urgent ?? 0;
  if (!todo && !doing) return null;
  const urgentText = urgent ? `, ${urgent === 1 ? "1 urgente" : `${urgent} urgenti`} 🔴 (/bacheca urgente)` : "";
  return `🗂 <b>Bacheca:</b> ${todo} da fare, ${doing} in corso${urgentText} (/bacheca)`;
}

// ---------------------------------------------------------------------------
// Azioni
// ---------------------------------------------------------------------------

export type TaskAction = "take" | "done" | "drop" | "reopen";

async function setPriority(db: D1Database, id: number, priority: number, now: number): Promise<KanbanTask | null> {
  const res = await db
    .prepare("UPDATE kanban_tasks SET priority = ?2, updated_at = ?3 WHERE id = ?1 AND deleted_at IS NULL")
    .bind(id, priority, now)
    .run();
  return res.meta.changes ? getTask(db, id) : null;
}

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
    return t ? cardFor(db, t) : { text: NOT_FOUND };
  }

  switch (command) {
    case "/bacheca":
    case "/kanban":
      return { text: await buildBoard(db, now, arg) };

    case "/nuovo": {
      // "#etichetta" e "!priorità" in mezzo al testo non fanno parte del titolo.
      const labels: KanbanLabel[] = [];
      const unknown: string[] = [];
      let priority = DEFAULT_PRIORITY;
      const words: string[] = [];
      for (const word of arg.split(/\s+/).filter(Boolean)) {
        if (/^#[^#\s]+$/.test(word)) {
          const name = normalizeLabelName(word);
          const label = name ? await findLabel(db, name) : null;
          if (label) {
            if (!labels.some((l) => l.id === label.id)) labels.push(label);
          } else unknown.push(word);
          continue;
        }
        const prio = word.startsWith("!") ? parsePriority(word) : null;
        if (prio !== null) {
          priority = prio;
          continue;
        }
        words.push(word);
      }
      const title = words.join(" ");
      if (!title) return { text: "Scrivi l'attività dopo il comando, per esempio:\n<code>/nuovo Sistemare il login su Android #bug !alta</code>" };
      if (title.length > TITLE_MAX) return { text: `Al massimo ${TITLE_MAX} caratteri (questa ne ha ${title.length}).` };
      const row = await db
        .prepare("INSERT INTO kanban_tasks (title, created_by_name, created_at, updated_at, priority) VALUES (?1, ?2, ?3, ?3, ?4) RETURNING *")
        .bind(title, displayName(user), now, priority)
        .first<KanbanTask>();
      if (labels.length) {
        await db.batch(labels.map((l) => db.prepare("INSERT OR IGNORE INTO kanban_task_labels (task_id, label_id) VALUES (?, ?)").bind(row!.id, l.id)));
      }
      const reply = taskCard(row!, labels);
      if (unknown.length) {
        reply.text += `\n\n⚠️ Etichette che non esistono, non messe: ${unknown.map(escapeHtml).join(" ")}. Creale con <code>/etichette nuova nome</code>.`;
      }
      return reply;
    }

    case "/priorita":
    case "/priorità": {
      const [rawId, level] = arg.split(/\s+/);
      const id = parseTaskId(rawId);
      if (id === null) return { text: "Scrivi il numero e la priorità, per esempio <code>/priorita 7 alta</code> (urgente, alta, normale, bassa)." };
      const t = await getTask(db, id);
      if (!t) return { text: NOT_FOUND };
      if (!level) return priorityMenu(db, t);
      const priority = parsePriority(level);
      if (priority === null) return { text: "Le priorità sono: urgente, alta, normale, bassa." };
      const updated = await setPriority(db, id, priority, now);
      return updated ? cardFor(db, updated) : { text: NOT_FOUND };
    }

    case "/etichetta": {
      const [rawId, ...names] = arg.split(/\s+/).filter(Boolean);
      const id = parseTaskId(rawId);
      if (id === null) return { text: "Scrivi il numero e l'etichetta, per esempio <code>/etichetta 7 bug</code> (di nuovo per toglierla). L'elenco è su /etichette." };
      const t = await getTask(db, id);
      if (!t) return { text: NOT_FOUND };
      if (!names.length) return labelsMenu(db, t);
      const notes: string[] = [];
      for (const raw of names) {
        const name = normalizeLabelName(raw);
        const label = name ? await findLabel(db, name) : null;
        if (!label) {
          notes.push(`⚠️ ${escapeHtml(raw)} non esiste (creala con <code>/etichette nuova ${escapeHtml(name ?? "nome")}</code>)`);
          continue;
        }
        const on = await toggleLabel(db, id, label.id);
        notes.push(`${on ? "➕" : "➖"} ${labelTag(label)}`);
      }
      await db.prepare("UPDATE kanban_tasks SET updated_at = ? WHERE id = ?").bind(now, id).run();
      const reply = await cardFor(db, (await getTask(db, id))!);
      reply.text += `\n\n${notes.join("\n")}`;
      return reply;
    }

    case "/etichette": {
      const [sub, name, emoji] = arg.split(/\s+/).filter(Boolean);
      const action = sub?.toLowerCase();
      if (!action) return { text: await buildLabelList(db) };
      if (action === "nuova" || action === "crea") return { text: await createLabel(db, name, emoji, user, now) };
      if (action === "elimina" || action === "cancella") return { text: await deleteLabel(db, name, now) };
      return { text: "Scrivi <code>/etichette</code> per l'elenco, <code>/etichette nuova nome</code> o <code>/etichette elimina nome</code>." };
    }

    case "/prendo":
    case "/fatto":
    case "/lascio": {
      const id = parseTaskId(arg);
      if (id === null) return { text: `Scrivi il numero dell'attività, per esempio <code>${command} 7</code>. I numeri sono su /bacheca.` };
      const action: TaskAction = command === "/prendo" ? "take" : command === "/fatto" ? "done" : "drop";
      const t = await applyAction(db, id, action, user, now);
      return t ? cardFor(db, t) : { text: NOT_FOUND };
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
      return t ? cardFor(db, t) : { text: NOT_FOUND };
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
  const m = /^k:(take|done|drop|reopen|prio|lab|back|p[0-3]|l\d{1,9}):(\d{1,9})$/.exec(data);
  if (!m) return { toast: "Pulsante non valido." };
  const action = m[1]!;
  const id = Number(m[2]);
  const gone = { toast: "Attività non trovata: forse è stata eliminata.", card: { text: `🗑 #${id} non c'è più. Le attività sono su /bacheca.` } };

  if (action === "take" || action === "done" || action === "drop" || action === "reopen") {
    const t = await applyAction(db, id, action, user, now);
    return t ? { toast: TOASTS[action](t), card: await cardFor(db, t) } : gone;
  }
  if (/^p[0-3]$/.test(action)) {
    const t = await setPriority(db, id, Number(action.slice(1)), now);
    return t ? { toast: `Priorità: ${priorityOf(t).icon} ${priorityOf(t).label}`, card: await cardFor(db, t) } : gone;
  }
  const t = await getTask(db, id);
  if (!t) return gone;
  if (action === "prio") return { toast: "Scegli la priorità", card: await priorityMenu(db, t) };
  if (action === "lab") return { toast: "Scegli le etichette", card: await labelsMenu(db, t) };
  if (action === "back") return { toast: "Ok", card: await cardFor(db, t) };
  // l<n>: accende o spegne un'etichetta e resta nel menu, per sceglierne più di una.
  const label = await db.prepare("SELECT id, name, emoji FROM kanban_labels WHERE id = ? AND deleted_at IS NULL").bind(Number(action.slice(1))).first<KanbanLabel>();
  if (!label) return { toast: "Etichetta eliminata.", card: await labelsMenu(db, t) };
  const on = await toggleLabel(db, id, label.id);
  await db.prepare("UPDATE kanban_tasks SET updated_at = ? WHERE id = ?").bind(now, id).run();
  return { toast: `${on ? "Messa" : "Tolta"}: ${label.emoji} ${label.name}`, card: await labelsMenu(db, t) };
}
