// Forme delle risposte API. Tutti i valori dell'aura sono stringhe decimali esatte.
import type { Reaction } from "./schemas";

export type AuraString = string;

export interface UserPublic {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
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
  emoji: Reaction;
  count: number;
  mine: boolean;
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
  /** Solo per i post vecchi a votazione chiusa. */
  result: PostResult | null;
  reactions: ReactionCount[];
  commentCount: number;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Chi ha dato quanta aura su un post (per i post vecchi: chi ha votato cosa). */
export interface VoteEntry {
  user: UserPublic;
  value: AuraString;
}

export interface Comment {
  id: string;
  author: UserPublic;
  body: string;
  createdAt: number;
}

export interface LeaderboardEntry {
  rank: number;
  user: UserPublic;
  role: Role;
  aura: AuraString;
  /** Aura di 7 giorni fa. */
  weekAgoAura: AuraString;
  /** Posizione di 7 giorni fa (null se non era ancora nel gruppo). */
  weekAgoRank: number | null;
}

export interface AuraPoint {
  t: number;
  total: AuraString;
}

/** Profilo di un utente: aura totale e storico (i suoi post si leggono da /feed?user=). */
export interface UserProfile {
  user: UserPublic;
  aura: AuraString;
  friendship: FriendStatus | "self";
  /** Amici confermati. */
  friendsCount: number;
  /** Post su questa persona che chi guarda può vedere. */
  postsAboutCount: number;
  /** Post scritti da questa persona su altri, che chi guarda può vedere. */
  postsWrittenCount: number;
  history: AuraPoint[];
  bestGain: { postId: string; delta: AuraString } | null;
  worstLoss: { postId: string; delta: AuraString } | null;
}

/** Riepilogo per la Home: la tua aura e quante votazioni ti aspettano. */
export interface MeSummary {
  aura: AuraString;
  /** Post recenti (ultimi 7 giorni) sui tuoi amici dove non hai ancora dato aura. */
  pendingVotes: number;
}

export type PostNotificationType = "post_about_you" | "vote_closed" | "vote_needed";
export type FriendNotificationType = "friend_request" | "friend_accepted";
export type NotificationType = PostNotificationType | FriendNotificationType;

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
}

export type FriendStatus = "none" | "friends" | "outgoing" | "incoming";

export interface FriendUser {
  user: UserPublic;
  status: FriendStatus;
}

/** Persona suggerita da aggiungere agli amici (dalla 1.8.0). */
export interface FriendSuggestion {
  user: UserPublic;
  /** Quanti amici avete in comune. */
  mutualCount: number;
  /** Alcuni degli amici in comune (al massimo 3), per scrivere «Amici in comune: Luca e Anna». */
  mutualFriends: UserPublic[];
  /** Un gruppo in cui siete entrambi, se c'è (conta meno degli amici in comune). */
  groupName: string | null;
}

export interface FriendsOverview {
  friends: UserPublic[];
  /** Richieste ricevute, da accettare o rifiutare. */
  incoming: UserPublic[];
  /** Richieste inviate, in attesa. */
  outgoing: UserPublic[];
}
