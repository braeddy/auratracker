// Schemi Zod condivisi tra client e Worker: stessa validazione da entrambe le parti.
import { z } from "zod";
import { parseVote } from "./aura";
import { isSingleEmoji } from "./emoji";
import { findOffense, offenseMessage } from "./moderation";

export const LIMITS = {
  usernameMin: 3,
  usernameMax: 24,
  displayNameMax: 40,
  /** Descrizione del profilo (dalla 2.31.0). */
  bioMax: 150,
  bioLinesMax: 4,
  passwordMin: 8,
  passwordMax: 128,
  groupNameMax: 50,
  groupDescriptionMax: 280,
  postBodyMax: 500,
  commentMax: 300,
  /** Persone in un post (dalla 1.7.0). */
  postPeopleMax: 10,
  /** Foto e video in un post (dalla 2.18.0). */
  postMediaMax: 10,
  /** Persone avvisate per le «@» di un commento (dalla 2.18.0): le altre restano testo. */
  mentionsMax: 10,
} as const;

export { REACTIONS, type Reaction } from "./emoji";

const trimmed = (max: number, label: string) =>
  z
    .string({ error: `${label}: campo obbligatorio.` })
    .trim()
    .min(1, { error: `${label}: campo obbligatorio.` })
    .max(max, { error: `${label}: massimo ${max} caratteri.` });

/**
 * Filtro automatico dei testi offensivi (dalla 2.24.0, vedi `moderation.ts`): il messaggio dice cosa non va.
 * `name` per nomi, username e gruppi, dove le parole che sono anche cognomi passano.
 */
const clean = <T extends z.ZodType<string>>(schema: T, label: string, name = false) =>
  schema.superRefine((v, ctx) => {
    const kind = findOffense(v, { name });
    if (kind) ctx.addIssue({ code: "custom", message: offenseMessage(kind, label) });
  });

const usernameBase = z
  .string({ error: "Username obbligatorio." })
  .trim()
  .min(LIMITS.usernameMin, { error: `L'username deve avere almeno ${LIMITS.usernameMin} caratteri.` })
  .max(LIMITS.usernameMax, { error: `L'username può avere al massimo ${LIMITS.usernameMax} caratteri.` })
  .regex(/^[a-zA-Z0-9_.]+$/, { error: "L'username può contenere solo lettere, numeri, punto e underscore." });
export const usernameSchema = clean(usernameBase, "L'username", true);

export const displayNameSchema = clean(trimmed(LIMITS.displayNameMax, "Nome visualizzato"), "Il nome", true);

const passwordSchema = z
  .string({ error: "Password obbligatoria." })
  .min(LIMITS.passwordMin, { error: `La password deve avere almeno ${LIMITS.passwordMin} caratteri.` })
  .max(LIMITS.passwordMax, { error: `La password può avere al massimo ${LIMITS.passwordMax} caratteri.` });

/** Email facoltativa per recuperare la password (dalla 2.35.0): sempre in minuscolo, così è unica. */
export const emailSchema = z
  .string({ error: "Inserisci l'email." })
  .trim()
  .toLowerCase()
  .min(1, { error: "Inserisci l'email." })
  .max(254, { error: "L'email è troppo lunga." })
  .pipe(z.email({ error: "Scrivi un'email valida, per esempio nome@esempio.it." }));

export const registerSchema = z.object({
  username: usernameSchema,
  displayName: displayNameSchema,
  password: passwordSchema,
  /** Facoltativa (dalla 2.35.0): vuota o assente = nessuna. Vale solo dopo la conferma dal link. */
  email: z.preprocess((v) => (typeof v === "string" && !v.trim() ? undefined : v), emailSchema.optional()),
  /** Dalla 2.16.0 i client lo mandano sempre (la registrazione dice che si accettano i termini); le app vecchie no. */
  acceptTerms: z.literal(true).optional(),
});

export const loginSchema = z.object({
  username: z.string().trim().min(1, { error: "Inserisci l'username." }).max(LIMITS.usernameMax),
  password: z.string().min(1, { error: "Inserisci la password." }).max(LIMITS.passwordMax),
});

/**
 * Descrizione del profilo (dalla 2.31.0): facoltativa, fino a 150 caratteri e 4 righe. Spazi in fondo alle righe
 * e righe vuote in più si tolgono; vuota vuol dire «nessuna descrizione».
 */
export const bioSchema = clean(
  z
    .string()
    .transform((v) =>
      v
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((l) => l.trimEnd())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim(),
    )
    .pipe(
      z
        .string()
        .max(LIMITS.bioMax, { error: `Descrizione: massimo ${LIMITS.bioMax} caratteri.` })
        .refine((v) => v.split("\n").length <= LIMITS.bioLinesMax, { error: `Descrizione: massimo ${LIMITS.bioLinesMax} righe.` }),
    ),
  "La descrizione",
);

/** Nome e descrizione: si manda solo quello che cambia (le app vecchie mandano solo il nome). */
export const updateMeSchema = z
  .object({
    displayName: displayNameSchema.optional(),
    bio: bioSchema.optional(),
  })
  .refine((v) => v.displayName !== undefined || v.bio !== undefined, { error: "Niente da salvare." });

/** Cambio username (dalla 2.11.0): lo username nuovo e la password dell'account per confermare. */
export const changeUsernameSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1, { error: "Inserisci la password." }).max(LIMITS.passwordMax),
});

/** Cambio password (dalla 2.35.0): quella di adesso e quella nuova. */
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, { error: "Inserisci la password di adesso." }).max(LIMITS.passwordMax),
  newPassword: passwordSchema,
});

/** Aggiungere o cambiare l'email, e toglierla (dalla 2.35.0): sempre con la password per conferma. */
export const setEmailSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: "Inserisci la password." }).max(LIMITS.passwordMax),
});
export const removeEmailSchema = setEmailSchema.pick({ password: true });

/** «Password dimenticata» (dalla 2.35.0): username o email. */
export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, { error: "Scrivi il tuo username o la tua email." }).max(254),
});

const accountToken = z.string().regex(/^[0-9a-f]{64}$/, { error: "Il link non è completo. Aprilo di nuovo dall'email." });
export const resetPasswordSchema = z.object({ token: accountToken, password: passwordSchema });
export const confirmEmailSchema = z.object({ token: accountToken });

/** Eliminazione dell'account (dalla 2.15.0): basta la password, per conferma. */
export const deleteAccountSchema = z.object({
  password: z.string().min(1, { error: "Inserisci la password." }).max(LIMITS.passwordMax),
});

/** Aura data: SOLO stringa intera (niente numeri JSON, decimali o notazione scientifica), entro ±1.000. */
export const voteValueSchema = z
  .string({ error: "L'aura deve essere un numero intero scritto come testo." })
  .regex(/^[+-]?\d+$/, { error: "L'aura deve essere un numero intero (niente decimali)." })
  .refine((v) => parseVote(v) !== null, { error: "Puoi dare da −1.000 a +1.000 aura." })
  .transform((v) => parseVote(v)!.toString());

export const groupSchema = z.object({
  name: clean(trimmed(LIMITS.groupNameMax, "Nome del gruppo"), "Il nome del gruppo", true),
  description: clean(
    z.string().trim().max(LIMITS.groupDescriptionMax, { error: `Descrizione: massimo ${LIMITS.groupDescriptionMax} caratteri.` }),
    "La descrizione",
  ).default(""),
  emoji: z
    .string()
    .trim()
    .min(1, { error: "Scegli un'emoji." })
    .max(16, { error: "Emoji non valida." })
    .default("✨"),
});

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  // I nuovi codici sono di 8 caratteri; quelli vecchi da 6 restano validi.
  .regex(/^[A-Z0-9]{6,10}$/, { error: "Codice invito non valido." });

export const memberRoleSchema = z.object({
  role: z.enum(["admin", "member"], { error: "Ruolo non valido." }),
});

/** Il testo di un post, nuovo o modificato. */
const postBodySchema = clean(
  z.string().trim().max(LIMITS.postBodyMax, { error: `Testo: massimo ${LIMITS.postBodyMax} caratteri.` }),
  "Il testo",
);

export const createPostSchema = z
  .object({
  /** Le persone del post, la prima in testa (dalla 1.7.0; al massimo 10, il server lo controlla). */
  targetUserIds: z.array(z.string().min(1).max(64)).min(1, { error: "Scegli la persona." }).max(20).optional(),
  /** Una persona sola: come prima della 1.7.0 (per le app non ancora aggiornate). */
  targetUserId: z.string().min(1, { error: "Scegli la persona." }).max(64).optional(),
  /** Dalla 2.8.0 può restare vuoto se c'è una foto o un video. */
  body: postBodySchema.default(""),
  /** L'aura che dà l'autore (la sua aggiunta). Non serve se il post è su di sé. */
  proposedValue: voteValueSchema.optional(),
  imageKey: z.string().max(200).optional(),
  /** Più foto o video, in ordine (dalla 2.18.0; il primo è la copertina). Se c'è, vale al posto di imageKey. */
  imageKeys: z.array(z.string().max(200)).max(LIMITS.postMediaMax, { error: `Al massimo ${LIMITS.postMediaMax} foto o video.` }).optional(),
  /** Solo per le app ferme alla 2.10–2.11: «close» (amici stretti, tolti nella 2.12.0) viene rifiutato. */
  // «close» (amici stretti, 2.10–2.11) non c'è più: un'app così vecchia riceve un errore invece di pubblicare per tutti
  audience: z.enum(["friends"]).optional(),
})
  .refine((p) => p.body.length > 0 || !!p.imageKey || (p.imageKeys?.length ?? 0) > 0, { path: ["body"], error: "Scrivi cosa è successo o aggiungi una foto o un video." });

/** Consenso per foto e video di un post su di te (dalla 2.23.0). */
/**
 * Il sì o il no su foto e video di un post in attesa (dalla 2.23.0). Con `keep` (le posizioni da 0 dei media da
 * tenere) si sceglie foto per foto: tutte = sì, nessuna = no. Senza `keep` il sì vale per tutte.
 */
export const mediaConsentSchema = z.object({
  approve: z.boolean(),
  keep: z.array(z.number().int().min(0).max(LIMITS.postMediaMax - 1)).max(LIMITS.postMediaMax).optional(),
});

/** Quali foto e video togliere da un post già uscito (posizioni da 0); senza `remove` vanno via tutti (dalla 2.23.0). */
export const removeMediaSchema = z.object({
  remove: z.array(z.number().int().min(0).max(LIMITS.postMediaMax - 1)).max(LIMITS.postMediaMax).optional(),
});

export const voteSchema = z.object({
  value: voteValueSchema,
});

/** Archivia (true) o rimette nel profilo (false) un tuo post (dalla 2.19.0). */
/** Nuovo testo di un post (dalla 2.20.0): vuoto solo se il post ha una foto o un video, lo controlla il server. */
export const editPostSchema = z.object({
  body: postBodySchema.default(""),
});

export const archivePostSchema = z.object({
  archived: z.boolean({ error: "Archiviare o no?" }),
});

export const commentSchema = z.object({
  body: clean(trimmed(LIMITS.commentMax, "Commento"), "Il commento"),
});

/** Una delle cinque reazioni fisse o, dalla 2.21.0, un'emoji qualsiasi (una sola). */
export const reactionSchema = z.string().refine(isSingleEmoji, { error: "Reazione non valida: scegli un'emoji." });

/** Impostazioni salvate sul server (valgono su tutti i dispositivi). */
/** Le preferenze push: una per tipo di notifica dei post, più una per le amicizie (richieste e accettazioni). */
export const NOTIFY_TYPES = ["post_about_you", "vote_needed", "vote_closed", "friends", "mentions", "comment_likes"] as const;
export const userSettingsSchema = z.object({
  push: z.object({
    post_about_you: z.boolean(),
    vote_needed: z.boolean(),
    vote_closed: z.boolean(),
    // aggiunta dopo: le impostazioni già salvate non ce l'hanno, quindi è attiva di partenza
    friends: z.boolean().default(true),
    // menzioni nei commenti (dalla 2.18.0): attiva anche per chi ha già salvato le impostazioni
    mentions: z.boolean().default(true),
    // «mi piace» ai tuoi commenti (dalla 2.30.0): attiva anche per chi ha già salvato le impostazioni
    comment_likes: z.boolean().default(true),
  }),
});
export type UserSettings = z.infer<typeof userSettingsSchema>;
export const DEFAULT_SETTINGS: UserSettings = { push: { post_about_you: true, vote_needed: true, vote_closed: true, friends: true, mentions: true, comment_likes: true } };

/** Abbonamento push come lo restituisce PushSubscription.toJSON() nel browser. */
export const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/, error: "Indirizzo push non valido." }).max(1000),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
});

/** Token di un dispositivo dell'app (dalla 2.26.0): APNs su iOS (esadecimale), FCM su Android. */
export const deviceTokenSchema = z.discriminatedUnion("platform", [
  z.object({
    platform: z.literal("ios"),
    token: z.string().regex(/^[0-9a-fA-F]{32,200}$/, "Token del dispositivo non valido.").transform((t) => t.toLowerCase()),
    /** Token dell'ambiente di prova di APNs (build di sviluppo). */
    sandbox: z.boolean().optional().default(false),
  }),
  z.object({
    platform: z.literal("android"),
    token: z.string().regex(/^[A-Za-z0-9_:-]{20,4096}$/, "Token del dispositivo non valido."),
    sandbox: z.boolean().optional().default(false),
  }),
]);

export const markReadSchema = z.object({
  ids: z.array(z.string().max(64)).max(200).optional(),
  /** Dalla 2.1.0: le notifiche di questi post (visti scorrendo il feed o aperti). */
  postIds: z.array(z.string().max(64)).max(100).optional(),
  /** Dalla 2.18.0: le menzioni nei commenti di questi post (post aperti). `postIds` le lascia stare: nel feed i commenti non si vedono. */
  mentionPostIds: z.array(z.string().max(64)).max(100).optional(),
});

// ---------------------------------------------------------------------------
// Segnalazioni (dalla 2.16.0): post, commenti e persone; dalla 2.19.0 anche l'aura data da qualcuno su un post.
// Il team le modera dalla dashboard admin.
// ---------------------------------------------------------------------------

export const REPORT_REASONS = {
  bullismo: "Bullismo o presa in giro pesante",
  offensivo: "Insulti o linguaggio offensivo",
  odio: "Odio o discriminazione",
  nudita: "Nudità o contenuti sessuali",
  violenza: "Violenza o minacce",
  privacy: "Foto o dati personali senza permesso",
  spam: "Spam o account falso",
  // per l'aura data (dalla 2.19.0)
  dispetto: "Aura tolta per dispetto o vendetta",
  gonfiata: "Aura gonfiata per un accordo tra amici",
  esagerata: "Quantità esagerata per quello che è successo",
  altro: "Altro",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;
/** «vote» (dalla 2.19.0): l'aura che una persona (`targetId`) ha dato sul post `postId`. */
const REPORT_KINDS = ["post", "comment", "user", "vote"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** I motivi che si possono scegliere per ogni cosa segnalata (in quest'ordine). */
const CONTENT_REASONS: ReportReason[] = ["bullismo", "offensivo", "odio", "nudita", "violenza", "privacy", "spam", "altro"];
export const REPORT_REASONS_BY_KIND: Record<ReportKind, ReportReason[]> = {
  post: CONTENT_REASONS,
  comment: CONTENT_REASONS,
  user: CONTENT_REASONS,
  vote: ["dispetto", "gonfiata", "esagerata", "bullismo", "spam", "altro"],
};

export const reportSchema = z
  .object({
    kind: z.enum(REPORT_KINDS, { error: "Cosa vuoi segnalare?" }),
    targetId: z.string().min(1).max(64),
    /** Solo per «vote»: il post su cui è stata data l'aura. */
    postId: z.string().min(1).max(64).optional(),
    reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]], { error: "Scegli un motivo." }),
    note: z.string().trim().max(500, { error: "Massimo 500 caratteri." }).optional().default(""),
  })
  .refine((r) => r.kind !== "vote" || !!r.postId, { path: ["postId"], error: "Su quale post?" })
  .refine((r) => REPORT_REASONS_BY_KIND[r.kind].includes(r.reason), { path: ["reason"], error: "Scegli un motivo." });
export type ReportInput = z.input<typeof reportSchema>;

/** Decisione del team su una segnalazione: togliere il contenuto, eliminare l'account o lasciare tutto com'è. */
export const resolveReportSchema = z.object({
  action: z.enum(["remove", "delete_account", "dismiss"]),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreatePostInput = z.input<typeof createPostSchema>;

// ---------------------------------------------------------------------------
// Dashboard admin (dalla 2.8.0): bacheca del team. Stessi limiti del bot (services/kanban.ts).
// ---------------------------------------------------------------------------

export const TASK_TITLE_MAX = 200;
const taskTitle = z
  .string()
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .pipe(z.string().min(1, "Scrivi cosa c'è da fare.").max(TASK_TITLE_MAX, `Al massimo ${TASK_TITLE_MAX} caratteri.`));
const taskPriority = z.number().int().min(0).max(3);
const labelIds = z.array(z.number().int().positive()).max(30);

export const adminTaskCreateSchema = z.object({
  title: taskTitle,
  priority: taskPriority.default(2),
  labelIds: labelIds.default([]),
});

export const adminTaskUpdateSchema = z
  .object({
    status: z.enum(["todo", "doing", "done"]).optional(),
    title: taskTitle.optional(),
    priority: taskPriority.optional(),
    labelIds: labelIds.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Niente da cambiare.");

/** Badge «verificato» e accesso admin dalla dashboard (dalla 2.29.0). */
export const adminFlagSchema = z.object({ value: z.boolean() });

/** Sospensione di un account dalla dashboard (dalla 2.33.0). */
export const adminSuspendSchema = z.object({ value: z.boolean(), reason: z.string().trim().max(300).optional() });

/** Eliminazione di un account dalla dashboard (dalla 2.33.0): va riscritto lo username, per non sbagliare persona. */
export const adminDeleteUserSchema = z.object({ confirm: z.string().trim().min(1, "Scrivi lo username per confermare.").max(40) });

export const adminLabelSchema = z.object({
  name: z.string().max(40),
  emoji: z.string().max(16).optional(),
});

/** Errore dell'app o del sito mandato dal telefono (dalla 2.36.0, POST /api/client-error). */
export const clientErrorSchema = z.object({
  source: z.enum(["app", "sito"]),
  version: z.string().max(20),
  /** «iOS 27.1», «Android 16», o il nome del browser. */
  platform: z.string().max(40).optional(),
  /** La schermata, senza parametri. */
  screen: z.string().max(200).optional(),
  message: z.string().trim().min(1).max(600),
  stack: z.string().max(1500).optional(),
  /** L'errore ha chiuso l'app (mandato all'avvio successivo). */
  fatal: z.boolean().optional(),
});
export type ClientErrorInput = z.input<typeof clientErrorSchema>;
