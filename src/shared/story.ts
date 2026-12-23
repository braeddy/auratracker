import { formatFull } from "./aura";
import type { Post, UserPublic } from "./types";

/**
 * Il post come immagine per le storie (dalla 2.37.0, app 0.33.0): regole, testi e misure in comune. La webapp la
 * disegna su canvas (`src/client/lib/storyImage.ts`), l'app con i suoi componenti (`mobile/src/components/story-card.tsx`).
 */

export interface StoryOptions {
  photo: boolean;
  name: boolean;
  qr: boolean;
}
export const STORY_DEFAULTS: StoryOptions = { photo: true, name: true, qr: true };

/** Si condivide solo un post in cui ci sei, già uscito e che gli altri vedono: è la tua aura, non quella di un altro. */
export function canShareStory(post: Post, meId: string): boolean {
  return post.people.some((u) => u.id === meId) && post.status === "open" && !post.archived && !post.hidden && !post.awaiting;
}

/** La prima foto, solo se nel post ci sei soltanto tu: gli altri non hanno detto sì a uscire da AuraTracker. */
export function storyPhoto(post: Post, meId: string): string | null {
  if (post.people.length !== 1 || post.people[0]!.id !== meId) return null;
  const media = post.media?.length ? post.media : post.imageUrl ? [{ url: post.imageUrl, type: post.mediaType ?? "image" }] : [];
  return media.find((x) => x.type === "image")?.url ?? null;
}

export interface StoryContent {
  /** null con «Mostra il mio nome» spento. */
  person: UserPublic | null;
  title: string;
  subtitle: string;
  body: string;
  photoUrl: string | null;
  aura: string;
  tone: "up" | "down" | "zero";
  givers: string;
}

export function storyContent(post: Post, meId: string, options: StoryOptions): StoryContent {
  const me = post.people.find((u) => u.id === meId) ?? null;
  const others = post.people.length - 1;
  const total = BigInt(post.auraTotal);
  // chi ha scritto il post non si nomina mai, e nemmeno gli altri che ci sono dentro
  const told = post.author.id === meId ? "raccontato da me" : "raccontato da un amico";
  const company = others > 0 ? `con ${others === 1 ? "un altro amico" : `altri ${others} amici`} · ` : "";
  return {
    person: options.name ? me : null,
    title: options.name && me ? me.displayName : "Un post su di me",
    subtitle: company + told,
    body: post.body.trim().replace(/\s*\n\s*/g, "\n"),
    photoUrl: options.photo ? storyPhoto(post, meId) : null,
    aura: formatFull(total, true),
    tone: total > 0n ? "up" : total < 0n ? "down" : "zero",
    givers: post.giversCount === 0 ? "di aura, per ora" : `di aura, da ${post.giversCount} ${post.giversCount === 1 ? "amico" : "amici"}`,
  };
}

/** Misure e colori dell'immagine, in pixel su 1080 × 1920. Sopra e sotto resta libero dove Instagram mette i suoi comandi. */
export const STORY = {
  width: 1080,
  height: 1920,
  side: 84,
  top: 250,
  bottom: 330,
  inner: 912,
  logo: 60,
  photo: { height: 490, radius: 56, gap: 38 },
  avatar: { size: 104, gap: 28 },
  title: 46,
  subtitle: 34,
  bodyGap: 34,
  /** Altezza della riga dei testi; il numero sta più stretto. */
  line: 1.2,
  auraLine: 0.95,
  subtitleGap: 4,
  givers: { size: 38, gap: 18 },
  question: { size: 46, text: "E tu quanta aura hai?" },
  qr: { size: 212, radius: 6.2 },
  /** I due aloni dello sfondo: centro e raggi in parti di larghezza e altezza, `end` è dove diventano trasparenti. */
  glows: [
    { x: 1, y: 0, rx: 1.1, ry: 0.6, end: 0.58, rgb: "181, 164, 255", alpha: 0.34 },
    { x: 0, y: 1, rx: 0.9, ry: 0.55, end: 0.62, rgb: "42, 120, 214", alpha: 0.22 },
  ],
  color: {
    from: "#271f45",
    to: "#161227",
    text: "#ffffff",
    muted: "rgba(255, 255, 255, 0.75)",
    accent: "#b5a4ff",
    ink: "#1d1733",
    up: "#5fdc8c",
    down: "#ff8a8a",
    zero: "#ffffff",
  },
} as const;

/** Le grandezze del racconto da provare, con le righe che ci stanno: se non basta nemmeno l'ultima si taglia con «…». */
export function storyBodySteps(hasPhoto: boolean): Array<{ size: number; lines: number }> {
  const room = hasPhoto ? 230 : 540;
  return (hasPhoto ? [52, 46, 40, 36] : [66, 60, 54, 48, 42, 38]).map((size) => ({ size, lines: Math.floor(room / (size * STORY.line)) }));
}

/** Grandezza e distanza del numero. Con la foto finisce accanto al QR, quindi ha meno larghezza. */
export function storyAura(text: string, hasPhoto: boolean, hasQr: boolean): { size: number; gap: number } {
  const width = hasPhoto && hasQr ? STORY.inner - STORY.qr.size - 32 : STORY.inner;
  // larghezze del carattere più pesante, un po' abbondanti: cifre e segno 0,66, punto 0,32
  const ems = Array.from(text).reduce((sum, ch) => sum + (ch === "." ? 0.32 : 0.66), 0);
  return { size: Math.min(hasPhoto ? 172 : 236, Math.floor(width / ems)), gap: hasPhoto ? 36 : 76 };
}
