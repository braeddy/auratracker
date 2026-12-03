import { describe, expect, it } from "vitest";
import { formatCompact as fc, formatFull, parseShorthand, parseVote, roundedAverage, VOTE_LIMIT, voteStats } from "../src/shared/aura";
import { voteValueSchema } from "../src/shared/schemas";

const T = 1_000_000_000_000n; // mille miliardi

describe("media con BigInt", () => {
  it("media esatta e arrotondamento al più vicino", () => {
    expect(roundedAverage([10n, 20n])).toBe(15n);
    expect(roundedAverage([1n, 2n])).toBe(2n); // 1,5 → 2
    expect(roundedAverage([1n, 1n, 2n])).toBe(1n); // 1,33 → 1
    expect(roundedAverage([1n, 2n, 2n])).toBe(2n); // 1,67 → 2
  });

  it("valori negativi: la divisione BigInt tronca verso zero, ma noi arrotondiamo correttamente", () => {
    expect(roundedAverage([-1n, -2n])).toBe(-2n); // −1,5 → −2 (lontano da zero, simmetrico)
    expect(roundedAverage([-1n, -1n, -2n])).toBe(-1n); // −1,33 → −1
    expect(roundedAverage([-1n, -2n, -2n])).toBe(-2n); // −1,67 → −2
    expect(roundedAverage([-5n, 2n])).toBe(-2n); // −1,5 → −2
    expect(roundedAverage([-7n, 2n, 0n])).toBe(-2n); // −1,67 → −2
    expect(roundedAverage([3n, -4n])).toBe(-1n); // −0,5 → −1
    expect(roundedAverage([-1n, 1n])).toBe(0n);
  });

  it("voti da ±1.000 miliardi senza perdita di precisione", () => {
    expect(roundedAverage([T, T, T])).toBe(T);
    expect(roundedAverage([-T, -T])).toBe(-T);
    expect(roundedAverage([T, -T, T])).toBe(333_333_333_333n); // 333.333.333.333,33…
    expect(roundedAverage([T, T - 1n])).toBe(T); // 999.999.999.999,5 → 1.000.000.000.000
    expect(roundedAverage([-T, -(T - 1n)])).toBe(-T);
    expect(roundedAverage([T - 1n, T - 2n, T, T - 3n])).toBe(999_999_999_999n); // 999.999.999.998,5 → …999
  });

  it("statistiche: media, minimo, massimo, numero di votanti", () => {
    expect(voteStats([5n, -T, T, 7n])).toEqual({ avg: 3n, min: -T, max: T, count: 4 });
  });
});

describe("validazione dei voti", () => {
  it("accetta solo stringhe intere entro ±1.000 miliardi", () => {
    expect(parseVote("1000")).toBe(1_000n);
    expect(parseVote("-1000")).toBe(-1_000n);
    expect(parseVote("+42")).toBe(42n);
    expect(parseVote("0")).toBe(0n);
    expect(parseVote("1001")).toBeNull();
    expect(parseVote("-1001")).toBeNull();
    expect(parseVote("10000")).toBeNull();
    expect(parseVote("1.5")).toBeNull();
    expect(parseVote("1e12")).toBeNull();
    expect(parseVote(" 5")).toBeNull();
    expect(parseVote("")).toBeNull();
    expect(parseVote("0x10")).toBeNull();
    expect(parseVote("99999999999999999999999")).toBeNull();
  });

  it("lo schema Zod rifiuta numeri JSON, decimali, notazione scientifica e valori fuori intervallo", () => {
    expect(voteValueSchema.safeParse("-250").data).toBe("-250");
    expect(voteValueSchema.safeParse("+007").data).toBe("7");
    for (const bad of [1000, "1.5", "1e9", "1001", "-2500", "1000000000000", "abc", null]) {
      expect(voteValueSchema.safeParse(bad).success).toBe(false);
    }
    expect(VOTE_LIMIT).toBe(1_000n);
  });
});

describe("scorciatoie digitabili", () => {
  it.each([
    ["5k", 5_000n],
    ["5K", 5_000n],
    ["2,5M", 2_500_000n],
    ["2.5m", 2_500_000n],
    ["3mld", 3_000_000_000n],
    ["3B", 3_000_000_000n],
    ["1,5 mld", 1_500_000_000n],
    ["-200", -200n],
    ["−340mln", -340_000_000n],
    ["+1t", T],
    ["1.000.000", 1_000_000n],
    ["1500", 1_500n],
    ["0,001k", 1n],
  ])("%s → %s", (input, expected) => {
    expect(parseShorthand(input)).toBe(expected);
  });

  it.each(["", "abc", "1,5", "1.2345k", "5x", "1.00", "1,2,3k", "k"])("rifiuta %s", (input) => {
    expect(parseShorthand(input)).toBeNull();
  });
});

describe("formattazione italiana", () => {
  it("completa con separatori delle migliaia", () => {
    expect(formatFull(2_500_000_000n)).toBe("2.500.000.000");
    expect(formatFull("-340000000")).toBe("−340.000.000");
    expect(formatFull(2500n, true)).toBe("+2.500");
    expect(formatFull("123456789012345678901234567890")).toBe("123.456.789.012.345.678.901.234.567.890");
  });

  it("compatta (Intl mette uno spazio non separabile prima dell'unità)", () => {
    const formatCompact = (v: bigint) => fc(v).replace(/\u00a0/g, " ");
    expect(formatCompact(950n)).toBe("950");
    expect(formatCompact(2_500_000_000n)).toBe("2,5 Mld");
    expect(formatCompact(-340_000_000n)).toBe("−340 Mln");
    expect(formatCompact(1_999n)).toBe("1,9K"); // troncato, mai arrotondato per eccesso
  });
});
