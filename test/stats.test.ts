import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { GroupDetail, LeaderboardEntry, UserProfile } from "../src/shared/types";
import { befriend, circle, createPost, newUser, type User } from "./helpers";

const DAY = 24 * 60 * 60 * 1000;

async function setup(n = 4) {
  const users = await circle(n);
  const g = (await users[0]!.post<{ group: GroupDetail }>("/groups", { name: "Classifica" })).body.group;
  for (const u of users.slice(1)) await u.post(`/invites/${g.inviteCode}/join`);
  return { g, users };
}

async function setAura(userId: string, aura: bigint) {
  await env.DB.prepare("UPDATE users SET aura = ?, aura_sort = ? WHERE id = ?").bind(aura.toString(), Number(aura), userId).run();
}

/** Post con l'aura dell'autore (che si somma subito). */
async function closedPost(author: User, _others: User[], targetId: string, v: string) {
  return createPost(author, targetId, v, { body: `post ${v}` });
}

describe("classifica dei gruppi e profilo", () => {
  it("la classifica usa l'aura totale e ordina in modo esatto anche quando aura_sort (REAL) non distingue", async () => {
    const { g, users } = await setup(3);
    const big = 2n ** 60n;
    await setAura(users[0]!.id, big + 1n);
    await setAura(users[1]!.id, big + 3n); // stesso REAL di big+1, ma maggiore
    await setAura(users[2]!.id, -5n);
    const lb = (await users[0]!.get<{ leaderboard: LeaderboardEntry[] }>(`/groups/${g.id}/leaderboard`)).body.leaderboard;
    expect(lb.map((e) => e.aura)).toEqual([(big + 3n).toString(), (big + 1n).toString(), "-5"]);
    expect(lb.map((e) => e.rank)).toEqual([1, 2, 3]);
    expect((await (await newUser()).get(`/groups/${g.id}/leaderboard`)).status).toBe(403);
    // la posizione nel gruppo è anche nell'elenco dei gruppi
    const groups = (await users[2]!.get<{ groups: Array<{ id: string; myRank: number; myAura: string }> }>("/groups")).body.groups;
    expect(groups.find((x) => x.id === g.id)).toMatchObject({ myRank: 3, myAura: "-5" });
  });

  it("l'aura guadagnata fuori dal gruppo conta anche nella classifica del gruppo", async () => {
    const { g, users } = await setup(2);
    const [a, b] = users;
    const [x, y] = [await newUser(), await newUser()];
    await befriend(b!, x, y);
    await closedPost(x, [y, a!], b!.id, "40"); // x e y non sono nel gruppo
    const lb = (await a!.get<{ leaderboard: LeaderboardEntry[] }>(`/groups/${g.id}/leaderboard`)).body.leaderboard;
    expect(lb[0]).toMatchObject({ aura: "40", rank: 1 });
    expect(lb[0]!.user.id).toBe(b!.id);
  });

  it("andamento rispetto a 7 giorni fa", async () => {
    const { g, users } = await setup(3);
    const [a, b, c] = users;
    await env.DB.prepare("UPDATE group_members SET joined_at = ? WHERE group_id = ?").bind(Date.now() - 10 * DAY, g.id).run();
    await env.DB.prepare("UPDATE aura_seasons SET started_at = ?").bind(Date.now() - 30 * DAY).run(); // stagione iniziata da un mese
    // 8 giorni fa: a = 100, b = 50 (a primo). Oggi: b = 500 sorpassa a = 100.
    const p1 = await createPost(a!, c!.id, "1");
    const p2 = await createPost(a!, c!.id, "1");
    await env.DB.batch([
      env.DB.prepare("INSERT INTO aura_events (id, user_id, post_id, delta, total_after, total_after_sort, created_at) VALUES ('h1', ?, ?, '100', '100', 100, ?)").bind(a!.id, p1.id, Date.now() - 8 * DAY),
      env.DB.prepare("INSERT INTO aura_events (id, user_id, post_id, delta, total_after, total_after_sort, created_at) VALUES ('h2', ?, ?, '50', '50', 50, ?)").bind(b!.id, p2.id, Date.now() - 8 * DAY),
    ]);
    await setAura(a!.id, 100n);
    await setAura(b!.id, 500n);

    const lb = (await a!.get<{ leaderboard: LeaderboardEntry[] }>(`/groups/${g.id}/leaderboard`)).body.leaderboard;
    const ea = lb.find((e) => e.user.id === a!.id)!;
    const eb = lb.find((e) => e.user.id === b!.id)!;
    expect([eb.rank, eb.weekAgoRank, eb.weekAgoAura]).toEqual([1, 2, "50"]);
    expect([ea.rank, ea.weekAgoRank, ea.weekAgoAura]).toEqual([2, 1, "100"]);
  });

  it("profilo: totale, storico, miglior guadagno e peggior perdita; privato per chi non è amico", async () => {
    const [a, b, c, d] = await circle(4);
    await closedPost(a!, [b!, c!], d!.id, "100");
    const best = await closedPost(a!, [b!, c!], d!.id, "1000");
    const worst = await closedPost(a!, [b!, c!], d!.id, "-999");
    await closedPost(a!, [b!, c!], d!.id, "-3");

    const prof = (await b!.get<UserProfile>(`/users/${d!.id}/profile`)).body;
    expect(prof.aura).toBe((100n + 1_000n - 999n - 3n).toString());
    expect(prof.friendship).toBe("friends");
    expect(prof.history).toHaveLength(5); // punto iniziale + 4 variazioni
    expect(prof.history[0]!.total).toBe("0");
    expect(prof.history.at(-1)!.total).toBe(prof.aura);
    expect(prof.bestGain).toEqual({ postId: best.id, delta: "1000" });
    expect(prof.worstLoss).toEqual({ postId: worst.id, delta: "-999" });
    expect((await d!.get<UserProfile>(`/users/${d!.id}/profile`)).body.friendship).toBe("self");

    expect(prof.isPrivate).toBe(false);

    // chi non è amico (dalla 2.14.0) vede il profilo privato: aura e numeri, niente storico né record
    const stranger = await newUser();
    const priv = (await stranger.get<UserProfile>(`/users/${d!.id}/profile`)).body;
    expect(priv.friendship).toBe("none");
    expect(priv.isPrivate).toBe(true);
    expect(priv.aura).toBe(prof.aura);
    expect([priv.friendsCount, priv.postsAboutCount, priv.postsWrittenCount]).toEqual([3, 4, 0]);
    expect([priv.history, priv.bestGain, priv.worstLoss]).toEqual([[], null, null]);
    expect((await stranger.get<{ items: unknown[] }>(`/feed?user=${d!.id}`)).body.items).toEqual([]);
    // anche con la richiesta inviata, o nello stesso gruppo, resta privato finché non si è amici
    await stranger.post(`/friends/${d!.id}`);
    expect((await stranger.get<UserProfile>(`/users/${d!.id}/profile`)).body).toMatchObject({ friendship: "outgoing", isPrivate: true });
    const g = (await d!.post<{ group: GroupDetail }>("/groups", { name: "Insieme" })).body.group;
    await stranger.post(`/invites/${g.inviteCode}/join`);
    expect((await stranger.get<UserProfile>(`/users/${d!.id}/profile`)).body.isPrivate).toBe(true);
    // accettata la richiesta il profilo si apre
    await d!.post(`/friends/${stranger.id}`);
    const open = (await stranger.get<UserProfile>(`/users/${d!.id}/profile`)).body;
    expect([open.friendship, open.isPrivate, open.history.length]).toEqual(["friends", false, 5]);
    expect((await stranger.get<{ items: unknown[] }>(`/feed?user=${d!.id}`)).body.items).toHaveLength(4);
  });

  it("profilo social: numero di amici, post su di lui contati tra quelli visibili; gli «scritti» solo nel proprio profilo", async () => {
    const [a, b, c] = await circle(3);
    const x = await newUser(); // amico solo di b
    await befriend(b!, x);
    await createPost(a!, b!.id, "10");
    await createPost(c!, b!.id, "20");
    await createPost(b!, b!.id, "0"); // su di sé: conta tra i post su di lui, non tra gli scritti
    await createPost(b!, a!.id, "5");
    await createPost(b!, x.id, "7"); // a è amico dell'autore b ma non di x: dalla 2.1.0 non lo vede

    const prof = (await a!.get<UserProfile>(`/users/${b!.id}/profile`)).body;
    expect([prof.friendsCount, prof.postsAboutCount, prof.postsWrittenCount]).toEqual([3, 3, 0]);
    const own = (await b!.get<UserProfile>(`/users/${b!.id}/profile`)).body;
    expect([own.friendsCount, own.postsAboutCount, own.postsWrittenCount]).toEqual([3, 3, 2]);

    // gli elenchi del profilo: ?user= post su di lui; ?author= solo i propri
    const about = (await a!.get<{ items: Array<{ target: { id: string } }> }>(`/feed?user=${b!.id}`)).body.items;
    expect(about).toHaveLength(3);
    expect(about.every((p) => p.target.id === b!.id)).toBe(true);
    expect((await a!.get<{ items: unknown[] }>(`/feed?author=${b!.id}`)).body.items).toEqual([]);
    const written = (await b!.get<{ items: Array<{ author: { id: string }; target: { id: string } }> }>(`/feed?author=${b!.id}`)).body.items;
    expect(written).toHaveLength(2);
    expect(written.every((p) => p.author.id === b!.id && p.target.id !== b!.id)).toBe(true);
    // x vede i tre post su b (suo amico) e quello su di sé
    expect((await x.get<{ items: unknown[] }>("/feed")).body.items).toHaveLength(4);
  });
});
