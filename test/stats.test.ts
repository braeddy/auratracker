import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { GroupDetail, LeaderboardEntry, MemberProfile, Post } from "../src/shared/types";
import { newUser } from "./helpers";

const DAY = 24 * 60 * 60 * 1000;

async function setup(n = 4) {
  const users = [];
  for (let i = 0; i < n; i++) users.push(await newUser());
  const g = (await users[0]!.post<{ group: GroupDetail }>("/groups", { name: "Classifica" })).body.group;
  for (const u of users.slice(1)) await u.post(`/invites/${g.inviteCode}/join`);
  return { g, users };
}

async function setAura(groupId: string, userId: string, aura: bigint) {
  await env.DB.prepare("UPDATE group_members SET aura = ?, aura_sort = ? WHERE group_id = ? AND user_id = ?")
    .bind(aura.toString(), Number(aura), groupId, userId)
    .run();
}

describe("classifica e profilo", () => {
  it("ordina in modo esatto anche quando aura_sort (REAL) non distingue i valori", async () => {
    const { g, users } = await setup(3);
    const big = 2n ** 60n;
    await setAura(g.id, users[0]!.id, big + 1n);
    await setAura(g.id, users[1]!.id, big + 3n); // stesso REAL di big+1, ma maggiore
    await setAura(g.id, users[2]!.id, -5n);
    const lb = (await users[0]!.get<{ leaderboard: LeaderboardEntry[] }>(`/groups/${g.id}/leaderboard`)).body.leaderboard;
    expect(lb.map((e) => e.aura)).toEqual([(big + 3n).toString(), (big + 1n).toString(), "-5"]);
    expect(lb.map((e) => e.rank)).toEqual([1, 2, 3]);
  });

  it("andamento rispetto a 7 giorni fa", async () => {
    const { g, users } = await setup(3);
    const [a, b, c] = users;
    const old = Date.now() - 10 * DAY;
    await env.DB.prepare("UPDATE group_members SET joined_at = ? WHERE group_id = ?").bind(old, g.id).run();
    // 8 giorni fa: a = 100, b = 50 (a primo). Oggi: b = 500 sorpassa a = 100.
    const post = (await a!.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: c!.id, body: "x", proposedValue: "1" })).body.post;
    await env.DB.batch([
      env.DB.prepare("INSERT INTO aura_history (id, group_id, user_id, post_id, delta, total_after, total_after_sort, created_at) VALUES ('h1', ?, ?, ?, '100', '100', 100, ?)").bind(g.id, a!.id, post.id, Date.now() - 8 * DAY),
    ]);
    const post2 = (await a!.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: c!.id, body: "y", proposedValue: "1" })).body.post;
    await env.DB.prepare("INSERT INTO aura_history (id, group_id, user_id, post_id, delta, total_after, total_after_sort, created_at) VALUES ('h2', ?, ?, ?, '50', '50', 50, ?)").bind(g.id, b!.id, post2.id, Date.now() - 8 * DAY).run();
    await setAura(g.id, a!.id, 100n);
    await setAura(g.id, b!.id, 500n);

    const lb = (await a!.get<{ leaderboard: LeaderboardEntry[] }>(`/groups/${g.id}/leaderboard`)).body.leaderboard;
    const ea = lb.find((e) => e.user.id === a!.id)!;
    const eb = lb.find((e) => e.user.id === b!.id)!;
    expect([eb.rank, eb.weekAgoRank, eb.weekAgoAura]).toEqual([1, 2, "50"]);
    expect([ea.rank, ea.weekAgoRank, ea.weekAgoAura]).toEqual([2, 1, "100"]);
  });

  it("profilo del membro: totale, storico, miglior guadagno e peggior perdita, post che lo riguardano", async () => {
    const { g, users } = await setup(4);
    const [a, b, c, d] = users;
    const make = async (v: string) => {
      const p = (await a!.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: d!.id, body: `voto ${v}`, proposedValue: v })).body.post;
      await b!.put(`/posts/${p.id}/vote`, { value: v });
      await c!.put(`/posts/${p.id}/vote`, { value: v });
      return p;
    };
    await make("1000");
    const best = await make("1000000000000");
    const worst = await make("-999999999999");
    await make("-3");

    const prof = (await b!.get<MemberProfile>(`/groups/${g.id}/members/${d!.id}/profile`)).body;
    expect(prof.member.aura).toBe((1000n + 1_000_000_000_000n - 999_999_999_999n - 3n).toString());
    expect(prof.history).toHaveLength(5); // punto iniziale + 4 variazioni
    expect(prof.history[0]!.total).toBe("0");
    expect(prof.history.at(-1)!.total).toBe(prof.member.aura);
    expect(prof.bestGain).toEqual({ postId: best.id, delta: "1000000000000" });
    expect(prof.worstLoss).toEqual({ postId: worst.id, delta: "-999999999999" });
    expect(prof.posts).toHaveLength(4);
    expect((await (await newUser()).get(`/groups/${g.id}/members/${d!.id}/profile`)).status).toBe(403);
  });
});
