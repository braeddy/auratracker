import { describe, expect, it } from "vitest";
import { qrArt, qrMatrix, QR_MAX_BYTES } from "../src/shared/qr";
import { canShareStory, STORY, storyAura, storyContent, STORY_DEFAULTS, storyPhoto } from "../src/shared/story";
import type { Post, UserPublic } from "../src/shared/types";

const person = (id: string, displayName: string) => ({ id, username: id, displayName, avatarUrl: null }) as UserPublic;
const io = person("io", "Marco");
const anna = person("anna", "Anna");
const luca = person("luca", "Luca");

function post(over: Partial<Post> = {}): Post {
  const people = over.people ?? [io];
  return {
    id: "p1",
    author: anna,
    target: people[0]!,
    people,
    recipientIds: [],
    body: "Tuffo dal molo",
    imageUrl: null,
    mediaType: null,
    status: "open",
    createdAt: 0,
    auraTotal: "3850",
    giversCount: 18,
    myAura: null,
    canGive: false,
    archived: false,
    result: null,
    reactions: [],
    commentCount: 0,
    ...over,
  };
}
const foto = { imageUrl: "/api/files/a", mediaType: "image" as const };

describe("chi può condividere un post come immagine", () => {
  it("solo chi è nel post, anche se non l'ha scritto", () => {
    expect(canShareStory(post(), "io")).toBe(true);
    expect(canShareStory(post({ people: [io, luca] }), "io")).toBe(true);
    expect(canShareStory(post(), "anna")).toBe(false);
    expect(canShareStory(post(), "luca")).toBe(false);
  });

  it("solo un post uscito che si vede ancora", () => {
    expect(canShareStory(post({ status: "invalid" }), "io")).toBe(false);
    expect(canShareStory(post({ status: "closed" }), "io")).toBe(false);
    expect(canShareStory(post({ archived: true }), "io")).toBe(false);
    expect(canShareStory(post({ hidden: true }), "io")).toBe(false);
    expect(canShareStory(post({ awaiting: {} as Post["awaiting"] }), "io")).toBe(false);
  });
});

describe("cosa finisce nell'immagine", () => {
  it("la foto esce solo se nel post ci sei soltanto tu", () => {
    expect(storyPhoto(post(foto), "io")).toBe("/api/files/a");
    expect(storyPhoto(post({ ...foto, people: [io, luca] }), "io")).toBeNull();
    expect(storyPhoto(post(foto), "anna")).toBeNull();
  });

  it("i video no: si prende la prima foto, se c'è", () => {
    expect(storyPhoto(post({ imageUrl: "/api/files/v", mediaType: "video" }), "io")).toBeNull();
    const media = [{ url: "/api/files/v", type: "video" }, { url: "/api/files/b", type: "image" }] as Post["media"];
    expect(storyPhoto(post({ media }), "io")).toBe("/api/files/b");
  });

  it("chi l'ha scritto e gli altri del post non si nominano mai", () => {
    const c = storyContent(post({ people: [io, luca, person("eva", "Eva")] }), "io", STORY_DEFAULTS);
    expect(c.subtitle).toBe("con altri 2 amici · raccontato da un amico");
    expect(JSON.stringify(c)).not.toMatch(/Anna|Luca|Eva/);
    expect(storyContent(post({ people: [luca, io] }), "io", STORY_DEFAULTS).subtitle).toBe("con un altro amico · raccontato da un amico");
    expect(storyContent(post({ author: io }), "io", STORY_DEFAULTS).subtitle).toBe("raccontato da me");
  });

  it("si possono togliere il nome e la foto", () => {
    const c = storyContent(post(foto), "io", { photo: false, name: false, qr: true });
    expect(c).toMatchObject({ person: null, title: "Un post su di me", photoUrl: null });
    expect(JSON.stringify(c)).not.toContain("Marco");
  });

  it("l'aura è esatta, con segno e colore", () => {
    expect(storyContent(post(), "io", STORY_DEFAULTS)).toMatchObject({ aura: "+3.850", tone: "up", givers: "di aura, da 18 amici" });
    expect(storyContent(post({ auraTotal: "-1200", giversCount: 1 }), "io", STORY_DEFAULTS)).toMatchObject({ aura: "−1.200", tone: "down", givers: "di aura, da 1 amico" });
    expect(storyContent(post({ auraTotal: "0", giversCount: 0 }), "io", STORY_DEFAULTS)).toMatchObject({ aura: "0", tone: "zero", givers: "di aura, per ora" });
  });

  it("un numero enorme si rimpicciolisce invece di uscire dal bordo", () => {
    expect(storyAura("+3.850", false, true).size).toBe(236);
    const huge = storyAura("+999.999.999.999.999.999", true, true).size;
    expect(huge * (19 * 0.66 + 5 * 0.32)).toBeLessThanOrEqual(STORY.inner - STORY.qr.size);
  });
});

/** Lo stesso indirizzo disegnato da CoreImage (Apple), correzione M: riferimento esterno. */
const APPLE = [
  "11111110000100100111101111111",
  "10000010100101000011001000001",
  "10111010001100010000001011101",
  "10111010001011001011101011101",
  "10111010101011001111001011101",
  "10000010011100111101101000001",
  "11111110101010101010101111111",
  "00000000001000010111000000000",
  "10101010010000001111100010010",
  "11001101001011011000101001001",
  "10011011110010111100111110111",
  "01011001111111101110110100010",
  "01100010101100111101111001011",
  "01101101110100110100001001001",
  "10001111011111000000101001011",
  "01100101111100010110011101010",
  "01110110110110000100011101011",
  "00101101110111000110111001101",
  "10101110100010100110001110011",
  "01010000000001101111100001010",
  "10110111110110111100111110000",
  "00000000110100101101100010111",
  "11111110010111000001101011011",
  "10000010010010010110100011000",
  "10111010110100011100111110001",
  "10111010011011001000100010111",
  "10111010101110101000000111001",
  "10000010011010010111110000010",
  "11111110110110100101110010011",
];

describe("codice QR", () => {
  it("è identico a quello di un altro generatore", () => {
    expect(qrMatrix("https://auratracker.it/i/esempio1").map((r) => r.map((x) => (x ? "1" : "0")).join(""))).toEqual(APPLE);
  });

  it("cresce con il testo e rifiuta quello troppo lungo", () => {
    expect(qrMatrix("ciao")).toHaveLength(21);
    expect(qrMatrix("a".repeat(QR_MAX_BYTES))).toHaveLength(29);
    expect(() => qrMatrix("a".repeat(QR_MAX_BYTES + 1))).toThrow();
    expect(qrArt("ciao").size).toBe(27);
  });
});
