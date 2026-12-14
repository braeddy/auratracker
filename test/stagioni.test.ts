import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { assignTiers, endsInLabel, nextSeason, quarterStart, seasonAt, seasonEnd, seasonKeyString, seasonName, TIER_RULES } from "../src/shared/seasons";
import type { LeaderboardEntry, Post, SeasonRecap, SeasonStatus, UserProfile } from "../src/shared/types";
import worker from "../src/worker/index";
import { downsample } from "../src/worker/services/season";
import { auraOf, circle, createPost, newUser } from "./helpers";

async function runCron() {
  const ctx = createExecutionContext();
  await worker.scheduled(createScheduledController({ cron: "*/5 * * * *", scheduledTime: Date.now() }), env, ctx);
  await waitOnExecutionContext(ctx);
}

/** Fa scadere la stagione in corso (come se fosse passata la mezzanotte). */
const expireSeason = () => env.DB.prepare("UPDATE aura_seasons SET ends_at = ? WHERE closed_at IS NULL").bind(Date.now() - 1000).run();

describe("calendario delle stagioni", () => {
  it("le stagioni sono i trimestri, a mezzanotte italiana", () => {
    // 1° gennaio 2027, 00:00 in Italia = 31 dicembre 2026, 23:00 UTC
    expect(seasonEnd({ year: 2026, quarter: 4 })).toBe(Date.UTC(2026, 11, 31, 23));
    expect(seasonEnd({ year: 2026, quarter: 4 })).toBe(1798758000000);
    // 1° aprile 2027, 00:00 ora legale = 31 marzo, 22:00 UTC
    expect(quarterStart({ year: 2027, quarter: 2 })).toBe(Date.UTC(2027, 2, 31, 22));
    expect(nextSeason({ year: 2026, quarter: 4 })).toEqual({ year: 2027, quarter: 1 });
    expect(seasonKeyString(seasonAt(Date.UTC(2026, 11, 31, 22, 59)))).toBe("2026-4");
    expect(seasonKeyString(seasonAt(Date.UTC(2026, 11, 31, 23)))).toBe("2027-1");
    expect(seasonName({ year: 2027, quarter: 1 })).toBe("Inverno 2027");
    expect(endsInLabel(1000 + 3 * 86_400_000, 1000)).toBe("Finisce tra 3 giorni");
  });

  it("fasce a percentili tra chi ha giocato (dalla 2.28.0)", () => {
    const tiers = (auras: string[]) => {
      const m = assignTiers(auras.map((aura, i) => ({ id: String(i), aura })));
      return auras.map((_, i) => m.get(String(i)) ?? null);
    };
    // 20 giocatori da +20 a +1: Diamante 1 posto (5%), Oro fino al 3° (15%), Argento fino al 6° (30%), Bronzo fino al 10° (50%)
    const twenty = tiers(Array.from({ length: 20 }, (_, i) => String(20 - i)));
    expect(twenty.slice(0, 11)).toEqual(["diamond", "gold", "gold", "silver", "silver", "silver", "bronze", "bronze", "bronze", "bronze", null]);
    expect(twenty.slice(10).every((t) => t === null)).toBe(true);
    // a pari merito la stessa fascia, la migliore; chi viene dopo conta i posti occupati
    expect(tiers(["5", "5", "4", "1", "1", "1", "1", "1", "1", "1", "1", "1", "1", "1", "1", "1", "1", "1", "1", "1"]).slice(0, 4)).toEqual(["diamond", "diamond", "gold", "silver"]);
    // l'ordine conta l'aura esatta (BigInt), non l'ordine di arrivo
    expect(tiers(["1", "1000000000000000000001", "1000000000000000000000"])).toEqual([null, "diamond", null]);
    // fasce buone solo sopra 0, Maledetto solo sotto 0 e nell'ultimo 5%
    expect(tiers(["0", "0", "0"])).toEqual([null, null, null]);
    expect(tiers(["-1", "-2", "-3"])).toEqual([null, null, "cursed"]);
    expect(tiers(["100", ...Array(18).fill("0"), "-5000"])).toEqual(["diamond", ...Array(18).fill(null), "cursed"]);
    expect(assignTiers([]).size).toBe(0);
    // 42 giocatori: 2 Diamanti (il 5% per difetto), 6 nel primo 15%, 12 nel 30%, 21 nella metà, 2 Maledetti
    const many = tiers(Array.from({ length: 42 }, (_, i) => String(21 - i)));
    const count = (t: string) => many.filter((x) => x === t).length;
    expect([count("diamond"), count("gold"), count("silver"), count("bronze"), count("cursed")]).toEqual([2, 4, 6, 9, 2]);
    expect(TIER_RULES).toBe("💎 primo 5%, 🥇 primo 15%, 🥈 primo 30%, 🥉 prima metà");
  });

  it("lo storico ridotto tiene inizio, fine e picchi", () => {
    const pts: [number, string][] = Array.from({ length: 500 }, (_, i) => [i, String(i === 250 ? 99999 : i % 7)]);
    const out = downsample(pts, 60);
    expect(out.length).toBeLessThanOrEqual(60);
    expect(out[0]).toEqual(pts[0]);
    expect(out.at(-1)).toEqual(pts.at(-1));
    expect(out.some((p) => p[1] === "99999")).toBe(true);
  });
});

describe("fine della stagione", () => {
  it("la migrazione 0025 fa della stagione in corso l'Autunno 2026, fino al 1° gennaio", async () => {
    const row = await env.DB.prepare("SELECT quarter, ends_at, closed_at FROM aura_seasons ORDER BY id DESC LIMIT 1").first();
    expect(row).toEqual({ quarter: "2026-4", ends_at: 1798758000000, closed_at: null });
  });

  it("salva i risultati, chiude i post, azzera l'aura, prepara il bilancio; un secondo giro non cambia nulla", async () => {
    const [a, b, c] = await circle(3);
    const lonely = await newUser();
    const first = await createPost(a!, b!.id, "1000", { body: "Il post migliore" });
    await c!.put(`/posts/${first.id}/aura`, { value: "500" });
    const second = await createPost(c!, a!.id, "-300");
    await b!.put(`/posts/${second.id}/aura`, { value: "-200" });
    expect(await auraOf(b!.id)).toBe("1500");
    expect(await auraOf(a!.id)).toBe("-500");

    const before = (await a!.get<SeasonStatus>("/seasons/current")).body;
    expect(before.season.key).not.toBeNull();
    expect(before.unseenRecap).toBeNull();

    await expireSeason();
    // tra la scadenza e il cron l'aura non si dà
    expect((await c!.put(`/posts/${second.id}/aura`, { value: "10" })).status).toBe(409);

    await runCron();
    const { results: seasons } = await env.DB.prepare("SELECT id, started_at, quarter, ends_at, closed_at FROM aura_seasons ORDER BY id").all<{
      id: number;
      started_at: number;
      quarter: string;
      ends_at: number;
      closed_at: number | null;
    }>();
    const closed = seasons.at(-2)!;
    const now = seasons.at(-1)!;
    expect(closed.closed_at).not.toBeNull();
    expect(now.closed_at).toBeNull();
    expect(now.started_at).toBe(closed.closed_at);
    expect(now.ends_at).toBeGreaterThan(Date.now());

    // aura di tutti a 0, risultati salvati
    expect(await auraOf(b!.id)).toBe("0");
    expect(await auraOf(a!.id)).toBe("0");
    const res = await env.DB.prepare("SELECT user_id, aura, tier, friends_rank, friends_count, seen_at FROM season_results WHERE season_id = ?")
      .bind(closed.id)
      .all<{ user_id: string; aura: string; tier: string | null; friends_rank: number; friends_count: number; seen_at: number | null }>();
    const of = (id: string) => res.results.find((r) => r.user_id === id)!;
    // 3 giocatori (chi non ha giocato non conta): il primo è nel primo 5%, l'ultimo con aura negativa nell'ultimo 5%
    expect(of(b!.id)).toMatchObject({ aura: "1500", tier: "diamond", friends_rank: 1, friends_count: 3, seen_at: null });
    expect(of(a!.id)).toMatchObject({ aura: "-500", tier: "cursed", friends_rank: 3 });
    expect(of(c!.id)).toMatchObject({ aura: "0", tier: null });
    expect(of(lonely.id).tier).toBeNull();
    // chi non ha giocato non ha il bilancio da vedere
    expect(of(lonely.id).seen_at).not.toBeNull();

    // i post restano visibili ma chiusi
    const old = (await c!.get<{ post: Post }>(`/posts/${first.id}`)).body.post;
    expect(old.seasonClosed).toBe(true);
    expect(old.canGive).toBe(false);
    expect(old.auraTotal).toBe("1500");
    expect((await c!.put(`/posts/${first.id}/aura`, { value: "10" })).status).toBe(409);
    expect((await c!.delete(`/posts/${first.id}/aura`)).status).toBe(409);
    expect(await auraOf(b!.id)).toBe("0");
    // eliminare un post vecchio non tocca la stagione nuova
    expect((await a!.delete(`/posts/${first.id}`)).status).toBe(200);
    expect(await auraOf(b!.id)).toBe("0");

    // la stagione nuova parte da zero
    const fresh = await createPost(a!, b!.id, "200");
    expect(fresh.canGive).toBe(true);
    expect((await c!.put(`/posts/${fresh.id}/aura`, { value: "100" })).status).toBe(200);
    expect(await auraOf(b!.id)).toBe("300");

    // bilancio di b
    const status = (await b!.get<SeasonStatus>("/seasons/current")).body;
    expect(status.unseenRecap?.id).toBe(closed.id);
    const recap = (await b!.get<SeasonRecap>(`/seasons/${closed.id}/recap`)).body;
    expect(recap).toMatchObject({ aura: "1500", tier: "diamond", friendsRank: 1, friendsCount: 3, peak: "1500", low: "0", moves: 2, postsAbout: 1, given: "-200" });
    expect(recap.topGiver?.user.id).toBe(a!.id);
    expect(recap.topGiver?.total).toBe("1000");
    expect(recap.bestPost?.delta).toBe("1500");
    expect(recap.bestPost?.preview).toBeNull(); // il post è stato eliminato
    expect(recap.worstPost).toBeNull();
    expect(recap.bestDay?.delta).toBe("1500");
    expect(recap.history[0]!.total).toBe("0");
    expect(recap.history.at(-1)!.total).toBe("1500");

    // il bilancio di un altro non si vede
    expect((await a!.get(`/seasons/${closed.id}/recap`)).status).toBe(200);
    expect((await lonely.get(`/seasons/${closed.id}/recap`)).status).toBe(200);
    const intruder = await newUser();
    expect((await intruder.get(`/seasons/${closed.id}/recap`)).status).toBe(404);

    // visto: sparisce il banner
    await b!.post(`/seasons/${closed.id}/recap/seen`);
    expect((await b!.get<SeasonStatus>("/seasons/current")).body.unseenRecap).toBeNull();

    // trofei e cornice, pubblici
    const profile = (await intruder.get<UserProfile>(`/users/${b!.id}/profile`)).body;
    expect(profile.frame).toBe("diamond");
    expect(profile.trophies).toHaveLength(1);
    expect(profile.trophies![0]).toMatchObject({ tier: "diamond", aura: "1500" });
    const lb = (await c!.get<{ leaderboard: LeaderboardEntry[] }>("/leaderboard")).body.leaderboard;
    expect(lb.find((e) => e.user.id === b!.id)?.frame).toBe("diamond");
    expect(lb.find((e) => e.user.id === a!.id)?.frame).toBe("cursed");

    // un secondo giro non chiude di nuovo né cambia i risultati
    await runCron();
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM aura_seasons").first<{ n: number }>())!.n).toBe(seasons.length);
    expect(await auraOf(b!.id)).toBe("300");
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM season_results WHERE recap IS NULL").first<{ n: number }>())!.n).toBe(0);
  });
});
