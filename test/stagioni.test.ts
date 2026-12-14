import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { endsInLabel, nextSeason, quarterStart, seasonAt, seasonEnd, seasonKeyString, seasonName, tierFor } from "../src/shared/seasons";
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

  it("fasce ai confini", () => {
    expect(tierFor("40000")).toBe("diamond");
    expect(tierFor("39999")).toBe("gold");
    expect(tierFor("15000")).toBe("gold");
    expect(tierFor("5000")).toBe("silver");
    expect(tierFor("1000")).toBe("bronze");
    expect(tierFor("999")).toBeNull();
    expect(tierFor("0")).toBeNull();
    expect(tierFor("-4999")).toBeNull();
    expect(tierFor("-5000")).toBe("cursed");
    expect(tierFor("1000000000000000000000")).toBe("diamond");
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
    expect(of(b!.id)).toMatchObject({ aura: "1500", tier: "bronze", friends_rank: 1, friends_count: 3, seen_at: null });
    expect(of(a!.id)).toMatchObject({ aura: "-500", tier: null, friends_rank: 3 });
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
    expect(recap).toMatchObject({ aura: "1500", tier: "bronze", friendsRank: 1, friendsCount: 3, peak: "1500", low: "0", moves: 2, postsAbout: 1, given: "-200" });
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
    expect(profile.frame).toBe("bronze");
    expect(profile.trophies).toHaveLength(1);
    expect(profile.trophies![0]).toMatchObject({ tier: "bronze", aura: "1500" });
    const lb = (await c!.get<{ leaderboard: LeaderboardEntry[] }>("/leaderboard")).body.leaderboard;
    expect(lb.find((e) => e.user.id === b!.id)?.frame).toBe("bronze");
    expect(lb.find((e) => e.user.id === a!.id)?.frame).toBeNull();

    // un secondo giro non chiude di nuovo né cambia i risultati
    await runCron();
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM aura_seasons").first<{ n: number }>())!.n).toBe(seasons.length);
    expect(await auraOf(b!.id)).toBe("300");
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM season_results WHERE recap IS NULL").first<{ n: number }>())!.n).toBe(0);
  });
});
