import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { LeaderboardEntry } from "../src/shared/types";
import { befriend, circle, createPost, newUser } from "./helpers";

const lbOf = async (u: { get: <T>(p: string) => Promise<{ status: number; body: T }> }) =>
  (await u.get<{ leaderboard: LeaderboardEntry[] }>("/leaderboard")).body.leaderboard;

describe("classifica tra amici", () => {
  it("ci sei tu con tutti i tuoi amici, in ordine di aura; gli altri no", async () => {
    const [me, a, b] = await circle(3);
    const stranger = await newUser(); // amico di a, non mio
    await befriend(stranger, a!);
    await createPost(me!, a!.id, "300");
    await createPost(me!, b!.id, "-50");
    await createPost(a!, me!.id, "100");

    const lb = await lbOf(me!);
    expect(lb.map((e) => [e.rank, e.user.id, e.aura])).toEqual([
      [1, a!.id, "300"],
      [2, me!.id, "100"],
      [3, b!.id, "-50"],
    ]);
    // amicizie e iscrizioni di adesso: nessuno era in classifica 7 giorni fa
    expect(lb.every((e) => e.weekAgoRank === null)).toBe(true);
  });

  it("le posizioni di 7 giorni fa contano solo chi era già amico allora", async () => {
    const [me, a] = await circle(2);
    const nuovo = await newUser();
    await befriend(me!, nuovo);
    const old = Date.now() - 8 * 24 * 60 * 60 * 1000;
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET created_at = ? WHERE id IN (?, ?)").bind(old, me!.id, a!.id),
      env.DB.prepare("UPDATE friendships SET accepted_at = ? WHERE user_a = MIN(?2, ?3) AND user_b = MAX(?2, ?3)").bind(old, me!.id, a!.id),
    ]);
    const lb = await lbOf(me!);
    const byId = new Map(lb.map((e) => [e.user.id, e]));
    expect(byId.get(nuovo.id)!.weekAgoRank).toBeNull();
    expect(byId.get(me!.id)!.weekAgoRank).not.toBeNull();
    expect(byId.get(a!.id)!.weekAgoRank).not.toBeNull();
  });

  it("senza amici ci sei solo tu", async () => {
    const u = await newUser();
    expect((await lbOf(u)).map((e) => e.user.id)).toEqual([u.id]);
  });
});
