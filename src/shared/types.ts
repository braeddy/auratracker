// Forme delle risposte API. Tutti i valori dell'aura sono stringhe decimali esatte.

import type { SeasonTier } from "./seasons";

export type AuraString = string;

export interface UserPublic {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  /** Badge «verificato» accanto al nome, dato da un admin (dalla 2.29.0). Assente se non verificato. */
  verified?: boolean;
}

export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string> };
}

export type Role = "admin" | "member";

export interface GroupSummary {
  id: string;
  name: string;
  description: string;
  emoji: string;
  imageUrl: string | null;
  role: Role;
  /** La tua aura totale (è la stessa in tutti i gruppi). */
  myAura: AuraString;
  memberCount: number;
  /** La tua posizione nella classifica del gruppo. */
  myRank: number;
}

export interface GroupDetail extends GroupSummary {
  inviteCode: string;
  createdAt: number;
}

export interface InvitePreview {
  group: { id: string; name: string; description: string; emoji: string; imageUrl: string | null; memberCount: number };
  alreadyMember: boolean;
}

export interface Member {
  user: UserPublic;
  role: Role;
  aura: AuraString;
  joinedAt: number;
}

export type PostStatus = "open" | "closed" | "invalid";

export interface PostResult {
  avg: AuraString;
  voters: number;
  min: AuraString;
  max: AuraString;
}

export interface ReactionCount {
  /** Una delle cinque fisse o, dalla 2.21.0, un'emoji scelta dal pannello. */
  emoji: string;
  count: number;
  mine: boolean;
}

export interface PostMediaItem {
  url: string;
  type: "image" | "video";
}

export interface Post {
  id: string;
  author: UserPublic;
  /** La prima persona del post (uguale a people[0]). */
  target: UserPublic;
  /** Tutte le persone che il post riguarda, in ordine (dalla 1.7.0 possono essere più di una). */
  people: UserPublic[];
  /** A chi va la tua aura: le persone del post di cui sei amico. Vuoto se non puoi darne (o se nel post ci sei anche tu). */
  recipientIds: string[];
  body: string;
  imageUrl: string | null;
  /** Tipo del file allegato (foto o video), se presente. */
  mediaType: "image" | "video" | null;
  /**
   * Tutte le foto e i video, in ordine (dalla 2.18.0; il primo è uguale a imageUrl/mediaType).
   * Facoltativo per i dati scritti a mano (landing, tutorial) e per chi legge risposte vecchie: in quel caso
   * vale il solo imageUrl.
   */
  media?: PostMediaItem[];
  /**
   * "open" = gli amici della persona possono dare aura (per sempre).
   * "closed" / "invalid" = post nati con le vecchie votazioni: risultato fisso in `result`.
   */
  status: PostStatus;
  createdAt: number;
  /** Aura che il post ha portato alla persona: somma delle aggiunte (o il risultato della vecchia votazione). */
  auraTotal: AuraString;
  /** Quanti hanno dato aura (o votato, per i post vecchi). */
  giversCount: number;
  /** La tua aggiunta su questo post, se c'è. */
  myAura: AuraString | null;
  /** Puoi dare aura adesso: sei amico di almeno una persona del post (e non ci sei tu) e il post è aperto. */
  canGive: boolean;
  /** Post di prima dell'azzeramento dell'aura: un ricordo, non conta più e non si dà più aura. */
  archived: boolean;
  /**
   * Post di una stagione già finita (dalla 2.27.0): si vede ancora, ma l'aura non si dà né si cambia più.
   * Assente nei worker vecchi.
   */
  seasonClosed?: boolean;
  /** Archiviato dall'autore (dalla 2.19.0): lo vede solo lui, l'aura resta. Assente nei worker vecchi. */
  hidden?: boolean;
  /** Quando l'autore ha cambiato il testo l'ultima volta (dalla 2.20.0); null se mai. Assente nei worker vecchi. */
  editedAt?: number | null;
  /**
   * Post con foto o video di altre persone che aspetta il loro sì (dalla 2.23.0): lo vedono solo l'autore e le
   * persone, e nessuno dà aura. null (o assente, con un worker vecchio) quando il post è uscito.
   */
  awaiting?: PostAwaiting | null;
  /** Puoi togliere foto e video da questo post già uscito: ci sei dentro (o l'hai scritto) e ne ha (dalla 2.23.0). */
  canRemoveMedia?: boolean;
  /** Solo per i post vecchi a votazione chiusa. */
  result: PostResult | null;
  reactions: ReactionCount[];
  commentCount: number;
}

export type MediaConsentStatus = "pending" | "approved" | "rejected" | "expired";

export interface PostAwaiting {
  /** Chi deve ancora decidere. */
  pending: UserPublic[];
  /** La tua decisione, se te l'hanno chiesta; null se non sei tra le persone a cui si chiede. */
  mine: MediaConsentStatus | null;
  /** Se hai approvato solo alcune foto: le loro posizioni (da 0). null = tutte, o non hai ancora deciso. */
  mineKept?: number[] | null;
  /** Quando scade l'attesa: dopo, chi non ha risposto conta come un no. */
  expiresAt: number;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Chi ha dato quanta aura su un post (per i post vecchi: chi ha votato cosa). */
export interface VoteEntry {
  user: UserPublic;
  value: AuraString;
  /** Le reazioni che la stessa persona ha messo al post, in ordine (dalla 2.21.0). Assente nei worker vecchi. */
  reactions?: string[];
}

export interface Comment {
  id: string;
  author: UserPublic;
  body: string;
  createdAt: number;
  /** Le persone citate con «@username» che esistono (dalla 2.18.0), per rendere i nomi toccabili. */
  mentions?: UserPublic[];
  /** Quanti «mi piace» ha il commento e se c'è il tuo (dalla 2.21.0). Assenti nei worker vecchi. */
  likes?: number;
  liked?: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  user: UserPublic;
  role: Role;
  aura: AuraString;
  /** Aura di 7 giorni fa. */
  weekAgoAura: AuraString;
  /** Posizione di 7 giorni fa (null se non era ancora nel gruppo, o tra i tuoi amici). */
  weekAgoRank: number | null;
  /** Fascia della stagione scorsa, per la cornice dell'avatar (dalla 2.27.0). Assente nei worker vecchi. */
  frame?: SeasonTier | null;
}

export interface AuraPoint {
  t: number;
  total: AuraString;
}

/** Profilo di un utente: aura totale e storico (i suoi post si leggono da /feed?user=). */
export interface UserProfile {
  user: UserPublic;
  /** Descrizione scritta dall'utente (dalla 2.31.0), visibile anche nei profili privati. Assente o "" se non c'è. */
  bio?: string;
  aura: AuraString;
  friendship: FriendStatus | "self";
  /**
   * Profilo privato (dalla 2.14.0): chi non è amico vede foto, nome, aura e numeri ma non i post, lo storico
   * e i record (`history` vuota, record null). I post contano tutti quelli della stagione su di lui.
   */
  isPrivate: boolean;
  /** L'hai bloccato tu (dalla 2.16.0): il profilo è privato e c'è «Sblocca». Assente se non c'è blocco. */
  blockedByMe?: boolean;
  /** Amici confermati. */
  friendsCount: number;
  /** Post su questa persona che chi guarda può vedere. */
  postsAboutCount: number;
  /** Post scritti da questa persona su altri: solo nel proprio profilo (dalla 2.1.0), negli altri 0. */
  postsWrittenCount: number;
  history: AuraPoint[];
  bestGain: { postId: string; delta: AuraString } | null;
  worstLoss: { postId: string; delta: AuraString } | null;
  /** Fascia della stagione scorsa, per la cornice dell'avatar (dalla 2.27.0). Assente nei worker vecchi. */
  frame?: SeasonTier | null;
  /** Le fasce delle stagioni finite, dalla più recente (dalla 2.27.0). Le vede chiunque apra il profilo. */
  trophies?: Trophy[];
  /** Fa parte del team (admin della dashboard): badge solo nel profilo (dalla 2.29.0). Assente se no. */
  admin?: boolean;
  /**
   * Le persone dietro l'aura della stagione (dalla 2.33.0). Assente nei worker vecchi e nei profili privati.
   * `nemesis` c'è solo nel proprio profilo: negli altri è assente.
   */
  people?: AuraPeople;
}

/** Fan numero uno, nemesi e quanti hanno dato aura nella stagione (dalla 2.33.0). */
export interface AuraPeople {
  /** Chi ha dato più aura in tutto (somma positiva). null se nessuno. */
  fan: { user: UserPublic; total: AuraString } | null;
  /** Chi ne ha tolta di più (somma negativa): solo nel proprio profilo. */
  nemesis?: { user: UserPublic; total: AuraString } | null;
  /** Persone diverse che hanno dato o tolto aura. */
  givers: number;
}

// ── Stagioni (dalla 2.27.0) ──────────────────────────────────────────────────────────────────────────

/** Una stagione: «2026-4» = Autunno 2026 (vedi src/shared/seasons.ts). */
export interface SeasonInfo {
  id: number;
  /** «2026-4»; null per le stagioni di prima della 2.27.0, che non erano trimestri. */
  key: string | null;
  name: string;
  emoji: string;
  startedAt: number;
  /** null per le stagioni di prima della 2.27.0. */
  endsAt: number | null;
}

/** GET /api/seasons/current */
export interface SeasonStatus {
  season: SeasonInfo;
  /** L'ultima settimana: banner nella Home e conto alla rovescia più in vista. */
  finalWeek: boolean;
  /** Il bilancio di una stagione finita che non hai ancora aperto. */
  unseenRecap: SeasonInfo | null;
}

/** Un trofeo nel profilo: la fascia di una stagione finita. */
export interface Trophy {
  season: SeasonInfo;
  tier: SeasonTier;
  aura: AuraString;
}

export interface RecapPost {
  postId: string;
  delta: AuraString;
  /** Inizio del testo, se il post esiste ancora e lo puoi vedere; altrimenti null («post eliminato»). */
  preview: string | null;
  /** La prima foto, se c'è e il post è ancora visibile. */
  imageUrl: string | null;
}

/** Bilancio di fine stagione (stile Wrapped): lo vede solo chi l'ha ricevuto. */
export interface SeasonRecap {
  season: SeasonInfo;
  aura: AuraString;
  tier: SeasonTier | null;
  /** Posizione tra te e i tuoi amici a fine stagione (1 = primo), e quanti eravate. */
  friendsRank: number;
  friendsCount: number;
  /** Aura più alta e più bassa toccata durante la stagione. */
  peak: AuraString;
  low: AuraString;
  /** L'andamento della stagione, al massimo 60 punti. */
  history: AuraPoint[];
  /** Quante volte la tua aura si è mossa. */
  moves: number;
  bestPost: RecapPost | null;
  worstPost: RecapPost | null;
  /** Chi ti ha dato più aura in tutto (somma), e a chi ne hai data di più. */
  topGiver: { user: UserPublic; total: AuraString } | null;
  topReceiver: { user: UserPublic; total: AuraString } | null;
  /** Aura data agli altri in tutto (somma con il segno). */
  given: AuraString;
  /** Il giorno (ora italiana, «2026-12-24») in cui hai guadagnato di più. */
  bestDay: { date: string; delta: AuraString } | null;
  /** Post su di te e post scritti da te nella stagione. */
  postsAbout: number;
  postsWritten: number;
}

/** L'email dell'account (dalla 2.35.0), solo per il proprietario. */
export interface AccountEmail {
  /** Quella confermata: serve per recuperare la password. */
  email: string | null;
  /** Quella nuova che aspetta la conferma dal link. */
  pending: string | null;
  /** false se il server non può mandare email (manca la chiave di Resend). */
  available: boolean;
}

/** Riepilogo per la Home: la tua aura e quante votazioni ti aspettano. */
export interface MeSummary {
  aura: AuraString;
  /** Post recenti (ultimi 7 giorni) sui tuoi amici dove non hai ancora dato aura. */
  pendingVotes: number;
}

export type PostNotificationType = "post_about_you" | "vote_closed" | "vote_needed";
export type FriendNotificationType = "friend_request" | "friend_accepted";
/**
 * «@username» in un commento (dalla 2.18.0, tabella mention_notifications) e, dalla 2.30.0, «mi piace» al tuo
 * commento (`comment_like`, tabella comment_like_notifications; solo per i client che lo chiedono con `?likes=1`).
 */
export type CommentNotificationType = "comment_mention" | "comment_like";
/** «Marco vuole pubblicare un post su di te con una foto» (dalla 2.23.0, tabella post_media_consents). */
export type ConsentNotificationType = "media_consent";
export type NotificationType = PostNotificationType | FriendNotificationType | CommentNotificationType | ConsentNotificationType;

export interface AppNotification {
  id: string;
  type: NotificationType;
  postId: string | null;
  /** Chi ha fatto l'azione (autore del post, chi chiede l'amicizia…). */
  actor: UserPublic | null;
  /** Di chi parla il post (per le notifiche sui post): la prima persona. */
  target: UserPublic | null;
  /** Quante altre persone riguarda il post, oltre a `target`. */
  othersCount: number;
  read: boolean;
  createdAt: number;
  /**
   * Aspetta ancora una tua risposta (dalla 2.30.0): richiesta d'amicizia da accettare, foto da approvare, post a cui
   * dare aura. Queste stanno in «Da fare» (`GET /api/notifications/todo`) e la pagina le toglie da «Attività».
   * Assente con i worker di prima.
   */
  todo?: boolean;
  /** Come è finita una notifica che chiedeva qualcosa (dalla 2.30.0); assente se non è finita o non chiedeva niente. */
  outcome?: NotificationOutcome;
  /** Con `outcome: "voted"`: l'aura che hai dato al post. */
  myAura?: AuraString;
}

/**
 * Esito di una notifica che chiedeva qualcosa (dalla 2.30.0): «voted» hai dato aura (vote_needed),
 * «approved»/«rejected»/«expired» la tua risposta sulle foto (media_consent). Le richieste d'amicizia non ne hanno:
 * accettate o rifiutate, la loro notifica si cancella.
 */
export type NotificationOutcome = "voted" | "approved" | "rejected" | "expired";

/** GET /api/notifications/todo (dalla 2.30.0): quello che aspetta una tua risposta, prima le foto e le amicizie. */
export interface NotificationTodo {
  items: AppNotification[];
}

export type FriendStatus = "none" | "friends" | "outgoing" | "incoming";

export interface FriendUser {
  user: UserPublic;
  status: FriendStatus;
}

/** Il link d'invito aperto (dalla 2.36.0): `friendship` è null per chi non ha fatto l'accesso. */
export interface InviteInfo {
  user: UserPublic;
  friendship: FriendStatus | "self" | null;
}

/** Persona suggerita da aggiungere agli amici (dalla 1.8.0). */
export interface FriendSuggestion {
  user: UserPublic;
  /** Quanti amici avete in comune. */
  mutualCount: number;
  /** Alcuni degli amici in comune (al massimo 3), per scrivere «Amici in comune: Luca e Anna». */
  mutualFriends: UserPublic[];
}

export interface FriendsOverview {
  friends: UserPublic[];
  /** Richieste ricevute, da accettare o rifiutare. */
  incoming: UserPublic[];
  /** Richieste inviate, in attesa. */
  outgoing: UserPublic[];
}

// ---------------------------------------------------------------------------
// Dashboard admin (dalla 2.8.0): gli stessi dati del bot Telegram, come JSON.
// ---------------------------------------------------------------------------

export interface AdminStats {
  users: number;
  users24h: number;
  users7d: number;
  posts: number;
  posts24h: number;
  posts7d: number;
  votes24h: number;
  comments24h: number;
  friendships24h: number;
  active24h: number;
  active7d: number;
  pushDevices: number;
  groups: number;
}

export interface AdminWeekDay {
  /** Mezzanotte del giorno (ora italiana), in millisecondi. */
  start: number;
  /** "mer 03/12" */
  label: string;
  users: number;
  posts: number;
  votes: number;
  active: number;
}

export interface AdminErrorEntry {
  at: number;
  source: string;
  message: string;
}

export interface AdminHealth {
  dbMs: number;
  cronLastRun: number | null;
  pendingContributions: number;
  pendingPush: number;
  orphanUploads: number;
  errors24h: number;
  lastError: AdminErrorEntry | null;
  pushConfigured: boolean;
  /** Chiavi delle push dell'app (dalla 2.26.0): APNs per iOS, FCM per Android. Facoltativo per i server più vecchi. */
  appPush?: { ios: boolean; android: boolean };
  /** Le cose che non vanno, in parole; vuoto se è tutto a posto. */
  problems: string[];
}

export interface AdminOverview {
  stats: AdminStats;
  week: AdminWeekDay[];
  health: AdminHealth;
  errors: AdminErrorEntry[];
  version: string;
  build: string;
  /** Segnalazioni da guardare (dalla 2.16.0; assente nei worker vecchi). */
  openReports?: number;
  /** Versioni dell'app usate negli ultimi 30 giorni, dalla più recente (dalla 2.36.0). */
  appVersions?: { version: string; users: number }[];
}

/** Aggiornamento dell'app (dalla 2.36.0, in GET /api/version): sotto `min` l'app chiede di aggiornarsi e si ferma. */
export interface AppUpdateInfo {
  min: string;
  ios: string;
  android: string;
}

/** Una segnalazione nella dashboard admin (dalla 2.16.0). */
export interface AdminReport {
  id: string;
  /** «vote» (dalla 2.19.0): l'aura data da `targetUser` sul post `postId`. */
  kind: "post" | "comment" | "user" | "vote";
  targetId: string;
  /** Il post da aprire: per un post è targetId, per un commento il post sotto cui sta. Null se non c'è più. */
  postId: string | null;
  /** Il contenuto c'è ancora (post o commento non eliminato, persona ancora iscritta, aura ancora data). */
  exists: boolean;
  reason: string;
  reasonLabel: string;
  note: string;
  /** Copia del testo al momento della segnalazione. */
  snapshot: string;
  status: "open" | "removed" | "dismissed";
  createdAt: number;
  resolvedAt: number | null;
  resolvedBy: string | null;
  /** Chi ha segnalato (null se ha eliminato l'account o se `auto`). */
  reporter: UserPublic | null;
  /** Di chi è il contenuto (null se ha eliminato l'account). */
  targetUser: UserPublic | null;
  /** Quante segnalazioni aperte ci sono sullo stesso contenuto. */
  sameTarget: number;
  /** Aperta dal controllo automatico delle foto (dalla 2.36.0). Con kind «user» riguarda solo la foto profilo. */
  auto: boolean;
  /** Foto e video del post segnalato, o la foto profilo; solo finché la segnalazione è aperta. */
  media: Array<{ url: string; type: "image" | "video" }>;
}

export interface AdminUserRow {
  id: string;
  username: string;
  displayName: string;
  createdAt: number;
  /** Badge «verificato» anche negli elenchi della dashboard (dalla 2.29.0). */
  verified?: boolean;
}

export interface AdminActiveUser extends AdminUserRow {
  actions: number;
  posts: number;
  votes: number;
  comments: number;
}

export interface AdminUserInfo extends AdminUserRow {
  aura: string;
  /** Badge «verificato» (dalla 2.29.0). */
  verified: boolean;
  /**
   * Accesso alla dashboard (dalla 2.29.0): "fixed" = in ADMIN_USERNAMES (non si toglie dalla dashboard),
   * "added" = dato da un admin dalla dashboard, null = no.
   */
  admin: "fixed" | "added" | null;
  /**
   * Ultimo accesso: l'ultima volta che ha usato l'app o il sito con la sessione (dalla 2.32.1, users.last_seen_at,
   * preciso a 5 minuti). Il nome resta quello di prima perché lo leggono anche le app già installate.
   */
  lastLoginAt: number | null;
  /** Ultimo login con username e password, cioè la sessione più recente ancora attiva (dalla 2.32.1). */
  lastSignInAt?: number | null;
  friends: number;
  postsAbout: number;
  postsWritten: number;
  auraGiven: number;
  pushDevices: number;
}

/** Un giorno del grafico degli attivi (dalla 2.33.0): chi ha aperto l'app o il sito quel giorno (user_days). */
export interface AdminActiveDay {
  /** 'AAAA-MM-GG', ora italiana. */
  day: string;
  /** "mer 03/12" */
  label: string;
  active: number;
  /** Iscritti quel giorno (per confronto). */
  signups: number;
}

/** Ritorno dopo l'iscrizione (dalla 2.33.0), per settimana d'iscrizione. null = è presto per dirlo. */
export interface AdminRetentionWeek {
  /** Lunedì della settimana, 'AAAA-MM-GG'. */
  week: string;
  label: string;
  users: number;
  d1: number | null;
  d7: number | null;
  d30: number | null;
}

/** Percorso del nuovo iscritto (dalla 2.33.0): quanti hanno fatto ogni passo. */
export interface AdminFunnel {
  users: number;
  friend: number;
  gaveAura: number;
  posted: number;
  notifications: number;
}

export interface AdminGrowth {
  /** Attivi (app o sito aperti) oggi, negli ultimi 7 e negli ultimi 30 giorni. */
  today: number;
  week: number;
  month: number;
  days: AdminActiveDay[];
  retention: AdminRetentionWeek[];
  funnel: { recent: AdminFunnel; all: AdminFunnel };
}

export type AdminUserSort = "recenti" | "accesso" | "aura" | "amici";
export type AdminUserFilter = "tutti" | "verificati" | "admin" | "sospesi";

/** Una riga dell'elenco utenti con filtri e ordinamento (dalla 2.33.0). */
export interface AdminUserListRow extends AdminUserRow {
  aura: string;
  lastSeenAt: number | null;
  friends: number;
  admin: boolean;
  suspended: boolean;
}

/** Una voce del diario delle azioni del team (dalla 2.33.0). */
export interface AdminAction {
  id: number;
  at: number;
  adminName: string;
  /** verify, unverify, admin_add, admin_remove, suspend, unsuspend, delete_account, report_remove, report_dismiss, report_delete_account */
  action: string;
  targetName: string | null;
  /** Username attuale, se l'account c'è ancora. */
  targetUsername: string | null;
  detail: string;
}

/** Una segnalazione vista dalla scheda della persona (dalla 2.33.0). */
export interface AdminUserReport {
  id: string;
  kind: "post" | "comment" | "user" | "vote";
  reasonLabel: string;
  snapshot: string;
  status: "open" | "removed" | "dismissed";
  createdAt: number;
  /** Chi ha segnalato (per le ricevute) o chi è stato segnalato (per le fatte); null se non c'è più. */
  other: { username: string; displayName: string } | null;
}

/** Moderazione sulla persona (dalla 2.33.0). */
export interface AdminModeration {
  suspendedAt: number | null;
  suspendedBy: string | null;
  suspendedReason: string | null;
  blocked: Array<{ username: string; displayName: string; at: number }>;
  blockedBy: Array<{ username: string; displayName: string; at: number }>;
  reportsReceived: AdminUserReport[];
  reportsMade: AdminUserReport[];
  actions: AdminAction[];
}

export interface AdminUsers {
  recent: AdminUserRow[];
  active: AdminActiveUser[];
  lonely: { total: number; pending: number; users: AdminUserRow[] };
}

export interface AdminLeaderboardEntry {
  rank: number;
  id: string;
  username: string;
  displayName: string;
  aura: string;
}

export interface AdminPost {
  id: string;
  body: string;
  createdAt: number;
  hasMedia: boolean;
  /** username di chi l'ha scritto e della prima persona; `others` = quante persone in più. */
  author: string;
  target: string;
  others: number;
  votes: number;
}

export interface AdminCommunity {
  /** I primi 10 e, se sono più di 13, gli ultimi 3 (come /classifica). */
  top: AdminLeaderboardEntry[];
  bottom: AdminLeaderboardEntry[];
  posts: AdminPost[];
}

/** Bacheca del team (la stessa del bot). Priorità: 0 urgente, 1 alta, 2 normale, 3 bassa. */
export type AdminTaskStatus = "todo" | "doing" | "done";

export interface AdminLabel {
  id: number;
  name: string;
  emoji: string;
}

export interface AdminTask {
  id: number;
  title: string;
  status: AdminTaskStatus;
  priority: number;
  assigneeName: string | null;
  /** Username dell'app di chi ci lavora, se è del team (dalla 2.8.0). */
  assigneeUsername: string | null;
  createdByName: string;
  createdAt: number;
  updatedAt: number;
  doneAt: number | null;
  labels: AdminLabel[];
}

/** Una persona del team: admin della dashboard, con il suo account Telegram se collegato. */
export interface AdminTeamMember {
  username: string;
  /** Nome nell'app; null se lo username non è ancora iscritto. */
  displayName: string | null;
  /** Username Telegram senza @, o null. */
  telegram: string | null;
}

export interface AdminBoard {
  tasks: AdminTask[];
  labels: Array<AdminLabel & { open: number }>;
  team: AdminTeamMember[];
}

/** Chi ha messo «mi piace» a un commento (dalla 2.30.0, `GET /api/comments/:commentId/likes`), dal più recente. */
export interface CommentLikes {
  users: UserPublic[];
}
