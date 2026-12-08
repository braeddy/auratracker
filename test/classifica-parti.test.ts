import { describe, expect, it } from "vitest";
import { splitLeaderboard } from "../src/shared/leaderboard";

const list = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe("splitLeaderboard", () => {
  it("podio, mezzo e i 3 peggiori dal peggiore in su, senza ripetere nessuno", () => {
    expect(splitLeaderboard(list(9))).toEqual({ podium: [1, 2, 3], middle: [4, 5, 6], worst: [9, 8, 7] });
  });
  it("con 6 persone niente mezzo", () => {
    expect(splitLeaderboard(list(6))).toEqual({ podium: [1, 2, 3], middle: [], worst: [6, 5, 4] });
  });
  it("con 4 o 5 persone i peggiori sono quelli dopo il podio", () => {
    expect(splitLeaderboard(list(4))).toEqual({ podium: [1, 2, 3], middle: [], worst: [4] });
    expect(splitLeaderboard(list(5))).toEqual({ podium: [1, 2, 3], middle: [], worst: [5, 4] });
  });
  it("con 3 persone o meno solo il podio", () => {
    expect(splitLeaderboard(list(2))).toEqual({ podium: [1, 2], middle: [], worst: [] });
  });
});
