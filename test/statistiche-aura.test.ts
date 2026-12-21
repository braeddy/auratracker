import { describe, expect, it } from "vitest";
import { auraCharacter, historyForPeriod, historySince } from "../src/shared/auraStats";
import type { AuraPoint, UserProfile } from "../src/shared/types";
import { circle, createPost } from "./helpers";

const DAY = 24 * 60 * 60 * 1000;
const pts = (...totals: number[]): AuraPoint[] => totals.map((v, i) => ({ t: i * DAY, total: String(v) }));

describe("statistiche della scheda Aura (dalla 2.33.0)", () => {
  it("fan numero uno per tutti, nemesi solo nel proprio profilo", async () => {
    const [a, b, c, d] = await circle(4);
    await createPost(b!, a!.id, "50");
    await createPost(c!, a!.id, "20");
    await createPost(b!, a!.id, "10");
    await createPost(d!, a!.id, "-30");

    const mine = (await a!.get<UserProfile>(`/users/${a!.id}/profile`)).body;
    expect(mine.people?.fan).toMatchObject({ user: { id: b!.id }, total: "60" });
    expect(mine.people?.nemesis).toMatchObject({ user: { id: d!.id }, total: "-30" });
    expect(mine.people?.givers).toBe(3);

    const theirs = (await c!.get<UserProfile>(`/users/${a!.id}/profile`)).body;
    expect(theirs.people?.fan?.user.id).toBe(b!.id);
    expect(theirs.people).not.toHaveProperty("nemesis");
  });

  it("chi ha un blocco con chi guarda non compare come fan", async () => {
    const [a, b, c] = await circle(3);
    await createPost(b!, a!.id, "50");
    await c!.post(`/users/${b!.id}/block`);
    const seen = (await c!.get<UserProfile>(`/users/${a!.id}/profile`)).body;
    expect(seen.people).toMatchObject({ fan: null, givers: 1 });
  });

  it("carattere: bilancio, picco, discesa, rimonta ed etichetta", () => {
    const s = auraCharacter(pts(0, 100, 40, 120, -60, 30, 200));
    expect(s).toMatchObject({ moves: 6, ups: 4, downs: 2, positiveShare: 67 });
    expect(s.peak).toEqual({ total: "200", t: 6 * DAY });
    expect(s.low).toEqual({ total: "-60", t: 4 * DAY });
    expect(s.maxDrop).toBe("180"); // da 120 a -60
    expect(s.comeback).toBe("260"); // da -60 a 200
    expect(s.label.title).toBe("Rimonta epica");
    expect(auraCharacter(pts(0, 10)).label.title).toBe("Ai primi passi");
    expect(auraCharacter(pts(0, -10, -20, -30, -25, -40)).label.title).toBe("Lato oscuro");
    expect(auraCharacter(pts(0, 10, 20, 30, 40, 50, 60, 55)).label.title).toBe("Aura angelica");
  });

  it("periodo del grafico: parte dal valore di allora", () => {
    const h = pts(0, 100, 150, 120);
    expect(historySince(h, 1.5 * DAY)).toEqual([
      { t: 1.5 * DAY, total: "100" },
      { t: 2 * DAY, total: "150" },
      { t: 3 * DAY, total: "120" },
    ]);
    expect(historySince(h, 10 * DAY)).toEqual([{ t: 10 * DAY, total: "120" }]);
    expect(historyForPeriod(h, "season", 3 * DAY)).toEqual(h);
    expect(historyForPeriod(h, "7", 3 * DAY)).toEqual(h);
  });
});
