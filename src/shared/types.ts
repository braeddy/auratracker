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
  myAura: AuraString;
  memberCount: number;
  pendingVotes: number;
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
  groupId: string;
  author: UserPublic;
  target: UserPublic;
  body: string;
  imageUrl: string | null;
  /** Tipo del file allegato (foto o video), se presente. */
  mediaType: "image" | "video" | null;
  /** Visibile a tutti solo a votazione chiusa; mentre è aperta solo all'autore. */
  proposedValue: AuraString | null;
  status: PostStatus;
  createdAt: number;
  closesAt: number;
  closedAt: number | null;
  votersCount: number;
  eligibleCount: number;
  myVote: AuraString | null;
  canVote: boolean;
  /** true se fai parte del gruppo del post (altrimenti lo vedi solo perché riguarda un tuo amico). */
  inMyGroup: boolean;
  result: PostResult | null;
  reactions: ReactionCount[];
  commentCount: number;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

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

export interface MemberProfile {
  member: Member;
  rank: number;
  history: AuraPoint[];
  bestGain: { postId: string; delta: AuraString } | null;
  worstLoss: { postId: string; delta: AuraString } | null;
  posts: Post[];
}

export type PostNotificationType = "post_about_you" | "vote_closed" | "vote_needed";
export type FriendNotificationType = "friend_request" | "friend_accepted";
export type NotificationType = PostNotificationType | FriendNotificationType;

export interface AppNotification {
  id: string;
  type: NotificationType;
  group: { id: string; name: string; emoji: string } | null;
  postId: string | null;
  actor: UserPublic | null;
  read: boolean;
  createdAt: number;
}

export type FriendStatus = "none" | "friends" | "outgoing" | "incoming";

export interface FriendUser {
  user: UserPublic;
  status: FriendStatus;
}

export interface FriendsOverview {
  friends: UserPublic[];
  /** Richieste ricevute, da accettare o rifiutare. */
  incoming: UserPublic[];
  /** Richieste inviate, in attesa. */
  outgoing: UserPublic[];
}
