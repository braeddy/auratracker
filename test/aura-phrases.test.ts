import { describe, expect, it } from "vitest";
import { auraPhrases, randomAuraPhrase } from "../src/shared/auraPhrases";

describe("frasi sotto l'aura del profilo", () => {
  it("sceglie la fascia giusta ai bordi", () => {
    const tier = (a: string) => auraPhrases(a)[0];
    expect(tier("10000")).toBe(tier("999999999999999999999"));
    expect(tier("9999")).toBe(tier("1000"));
    expect(tier("999")).toBe(tier("1"));
    expect(tier("0")).not.toBe(tier("1"));
    expect(tier("-1")).toBe(tier("-999"));
    expect(tier("-1000")).toBe(tier("-9999"));
    expect(tier("-10000")).toBe(tier("-999999999999999999999"));
    expect(new Set(["10000", "1000", "1", "0", "-1", "-1000", "-10000"].map(tier)).size).toBe(7);
  });

  it("pesca sempre una frase della fascia", () => {
    expect(randomAuraPhrase("0", () => 0)).toBe(auraPhrases("0")[0]);
    expect(auraPhrases("0")).toContain(randomAuraPhrase("0", () => 0.9999));
    expect(auraPhrases("abc")).toBe(auraPhrases("0"));
  });
});
