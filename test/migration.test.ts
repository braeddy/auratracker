// Migrazione 0007: i dati del modello a gruppi vengono copiati nel modello ad amici.
// Si creano righe "vecchie" (posts, votes, aura_history, notifications…) e si rieseguono le query di copia della 0007.
import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { Post } from "../src/shared/types";
import worker from "../src/worker/index";
import { auraOf, befriend, newUser } from "./helpers";

const T0 = Date.now() - 30 * 24 * 60 * 60 * 1000;
const H = 60 * 60 * 1000;

function copyQueries() {
  const m = env.TEST_MIGRATIONS.find((x) => x.name.startsWith("0007"))!;
  const start = m.queries.findIndex((q) => q.includes("INSERT INTO feed_posts"));
  expect(start).toBeGreaterThan(0);
  return m.queries.slice(start);
}

function queriesOf(prefix: string) {
  return env.TEST_MIGRATIONS.find((x) => x.name.startsWith(prefix))!.queries;
}

async function runCron() {
  const ctx = createExecutionContext();
  await worker.scheduled(createScheduledController({ cron: "*/5 * * * *", scheduledTime: Date.now() }), env, ctx);
  await waitOnExecutionContext(ctx);
}

describe("migrazione 0007 (gruppi → amici)", () => {
  it("copia post, voti e storico; aura totale = somma dei gruppi; i voti dei post aperti diventano aura", async () => {
    const [u1, u2, u3, u4, u5] = [await newUser(), await newUser(), await newUser(), await newUser(), await newUser()];
    const db = env.DB;
    const now = Date.now();
    const s = (sql: string, ...b: unknown[]) => db.prepare(sql).bind(...b);
    await db.batch([
      s("INSERT INTO groups (id, name, invite_code, created_by, created_at) VALUES ('g1', 'Uno', 'AAAAAAAA', ?, ?)", u1.id, T0),
      s("INSERT INTO groups (id, name, invite_code, created_by, created_at) VALUES ('g2', 'Due', 'BBBBBBBB', ?, ?)", u2.id, T0),
      ...[u1, u2, u3, u4].map((u) => s("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES ('g1', ?, 'member', ?)", u.id, T0)),
      ...[u2, u4].map((u) => s("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES ('g2', ?, 'member', ?)", u.id, T0)),
      // u5 entra in g1 dopo la pubblicazione di p4: non deve poter votare p4
      s("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES ('g1', ?, 'member', ?)", u5.id, now - H),
      // tre post chiusi su u4 in due gruppi: +100 (g1), −30 (g2), +5 (g1)
      ...[
        ["p1", "g1", 100, T0 + 1 * H],
        ["p2", "g2", -30, T0 + 2 * H],
        ["p3", "g1", 5, T0 + 3 * H],
      ].flatMap(([id, g, v, t]) => [
        s(
          `INSERT INTO posts (id, group_id, author_id, target_user_id, body, proposed_value, status, created_at, closes_at, closed_at, eligible_count, result_avg, result_voters)
           VALUES (?, ?, ?, ?, 'vecchio', ?, 'closed', ?, ?, ?, 2, ?, 2)`,
          id, g, u2.id, u4.id, String(v), t, (t as number) + 24 * H, (t as number) + H, String(v),
        ),
      ]),
      s("INSERT INTO aura_history (id, group_id, user_id, post_id, delta, total_after, total_after_sort, created_at) VALUES ('h1','g1',?,'p1','100','100',100,?)", u4.id, T0 + 1 * H),
      s("INSERT INTO aura_history (id, group_id, user_id, post_id, delta, total_after, total_after_sort, created_at) VALUES ('h2','g2',?,'p2','-30','-30',-30,?)", u4.id, T0 + 3 * H),
      s("INSERT INTO aura_history (id, group_id, user_id, post_id, delta, total_after, total_after_sort, created_at) VALUES ('h3','g1',?,'p3','5','105',105,?)", u4.id, T0 + 4 * H),
      s("UPDATE group_members SET aura = '105', aura_sort = 105 WHERE group_id = 'g1' AND user_id = ?", u4.id),
      s("UPDATE group_members SET aura = '-30', aura_sort = -30 WHERE group_id = 'g2' AND user_id = ?", u4.id),
      // post aperto in g1 su u3, con il voto (proposta) dell'autore u1
      s(
        `INSERT INTO posts (id, group_id, author_id, target_user_id, body, proposed_value, status, created_at, closes_at)
         VALUES ('p4', 'g1', ?, ?, 'aperto', '10', 'open', ?, ?)`,
        u1.id, u3.id, now - 2 * H, now + 22 * H,
      ),
      s("INSERT INTO votes (post_id, user_id, value, created_at, updated_at) VALUES ('p4', ?, '10', ?, ?)", u1.id, now - 2 * H, now - 2 * H),
      s("INSERT INTO comments (id, post_id, author_id, body, created_at) VALUES ('c1', 'p4', ?, 'commento', ?)", u2.id, now - H),
      s("INSERT INTO notifications (id, user_id, type, group_id, post_id, actor_id, created_at) VALUES ('n1', ?, 'vote_needed', 'g1', 'p4', ?, ?)", u2.id, u1.id, now - 2 * H),
    ]);

    await db.batch(copyQueries().map((q) => db.prepare(q)));

    // Aura unica = somma dei gruppi; storico ricalcolato in ordine di tempo.
    expect(await auraOf(u4.id)).toBe("75");
    const { results: ledger } = await db.prepare("SELECT post_id, delta, total_after FROM aura_ledger WHERE user_id = ? ORDER BY created_at").bind(u4.id).all();
    expect(ledger).toEqual([
      { post_id: "p1", delta: "100", total_after: "100" },
      { post_id: "p2", delta: "-30", total_after: "70" },
      { post_id: "p3", delta: "5", total_after: "75" },
    ]);

    // Post aperto: aventi diritto del vecchio gruppo (senza u3, interessato, e u5, entrato dopo), voto e commento conservati.
    const { results: voters } = await db.prepare("SELECT user_id FROM feed_post_voters WHERE post_id = 'p4'").all<{ user_id: string }>();
    expect(voters.map((v) => v.user_id).sort()).toEqual([u1.id, u2.id, u4.id].sort());
    expect(await db.prepare("SELECT eligible_count FROM feed_posts WHERE id = 'p4'").first("eligible_count")).toBe(3);
    expect(await db.prepare("SELECT body FROM feed_comments WHERE post_id = 'p4'").first("body")).toBe("commento");
    // notifiche copiate, già "inviate" (niente push doppie)
    const n = await db.prepare("SELECT type, pushed_at FROM user_notifications WHERE id = 'n1'").first<{ type: string; pushed_at: number | null }>();
    expect(n?.type).toBe("vote_needed");
    expect(n?.pushed_at).not.toBeNull();

    // Con la 0009 i voti dei post vecchi ancora aperti si sommano all'aura (una volta sola) al giro del cron.
    await runCron();
    await runCron();
    expect(await auraOf(u3.id)).toBe("10");
    // da ora dà aura chi è amico di u3
    await befriend(u2, u3);
    expect((await u2.put<{ post: Post }>("/posts/p4/aura", { value: "20" })).body.post.auraTotal).toBe("30");
    expect(await auraOf(u3.id)).toBe("30");
    expect((await u5.put("/posts/p4/aura", { value: "1" })).status).toBe(404);
  });

  it("0008: nei post vecchi aperti votano gli amici della persona più chi ha già votato", async () => {
    const [u1, u2, u3, u4, u5] = [await newUser(), await newUser(), await newUser(), await newUser(), await newUser()];
    const db = env.DB;
    const now = Date.now();
    const s = (sql: string, ...b: unknown[]) => db.prepare(sql).bind(...b);
    await db.batch([
      s("INSERT INTO groups (id, name, invite_code, created_by, created_at) VALUES ('g8', 'Otto', 'CCCCCCCC', ?, ?)", u1.id, T0),
      ...[u1, u2, u3, u4].map((u) => s("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES ('g8', ?, 'member', ?)", u.id, T0)),
      // p8 su u3: ha votato solo u1 (autore, non amico di u3)
      s("INSERT INTO posts (id, group_id, author_id, target_user_id, body, proposed_value, status, created_at, closes_at) VALUES ('p8', 'g8', ?, ?, 'x', '10', 'open', ?, ?)", u1.id, u3.id, now - H, now + 23 * H),
      s("INSERT INTO votes (post_id, user_id, value, created_at, updated_at) VALUES ('p8', ?, '10', ?, ?)", u1.id, now - H, now - H),
      s("INSERT INTO notifications (id, user_id, type, group_id, post_id, actor_id, created_at) VALUES ('n8a', ?, 'vote_needed', 'g8', 'p8', ?, ?)", u2.id, u1.id, now - H),
      s("INSERT INTO notifications (id, user_id, type, group_id, post_id, actor_id, created_at) VALUES ('n8b', ?, 'vote_needed', 'g8', 'p8', ?, ?)", u4.id, u1.id, now - H),
      // p9 su u4 (che non ha amici): hanno già votato u1 e u2 → dopo il ricalcolo hanno votato tutti
      s("INSERT INTO posts (id, group_id, author_id, target_user_id, body, proposed_value, status, created_at, closes_at) VALUES ('p9', 'g8', ?, ?, 'y', '6', 'open', ?, ?)", u1.id, u4.id, now - H, now + 23 * H),
      s("INSERT INTO votes (post_id, user_id, value, created_at, updated_at) VALUES ('p9', ?, '6', ?, ?)", u1.id, now - H, now - H),
      s("INSERT INTO votes (post_id, user_id, value, created_at, updated_at) VALUES ('p9', ?, '8', ?, ?)", u2.id, now - H, now - H),
    ]);
    // la copia della 0007 è già girata nel test precedente (stesso database): qui si ripete senza duplicati
    await db.batch(copyQueries().map((q) => db.prepare(q.replace(/^(\s*(?:--[^\n]*\n\s*)*)INSERT INTO/, "$1INSERT OR IGNORE INTO"))));
    expect(await db.prepare("SELECT eligible_count FROM feed_posts WHERE id = 'p8'").first("eligible_count")).toBe(3); // tutto il gruppo tranne u3

    // u3 è amico di u2 e di u5 (u5 non era nel gruppo)
    await befriend(u3, u2);
    await befriend(u3, u5);
    await db.batch(queriesOf("0008").map((q) => db.prepare(q)));

    const voters = async (id: string) =>
      (await db.prepare("SELECT user_id FROM feed_post_voters WHERE post_id = ?").bind(id).all<{ user_id: string }>()).results.map((r) => r.user_id).sort();
    expect(await voters("p8")).toEqual([u1.id, u2.id, u5.id].sort()); // u1 ha votato, u2 e u5 amici; u4 esce
    expect(await db.prepare("SELECT eligible_count FROM feed_posts WHERE id = 'p8'").first("eligible_count")).toBe(3);
    expect(await db.prepare("SELECT 1 FROM user_notifications WHERE id = 'n8b'").first()).toBeNull(); // u4 non deve più votare
    expect(await db.prepare("SELECT 1 FROM user_notifications WHERE id = 'n8a'").first()).not.toBeNull();
    expect(await voters("p9")).toEqual([u1.id, u2.id].sort());

    // u4 non vede più p8 (non è amico di nessuno dei due e non era tra chi aveva votato)
    expect((await u4.put("/posts/p8/aura", { value: "1" })).status).toBe(404);
    await runCron();
    expect(await auraOf(u3.id)).toBe("10"); // il voto di u1
    expect(await auraOf(u4.id)).toBe("14"); // p9: 6 + 8 sommati (niente più media)
    await u2.put("/posts/p8/aura", { value: "20" });
    expect(await auraOf(u3.id)).toBe("30");
    await runCron();
    expect(await auraOf(u4.id)).toBe("14");
    expect(await voters("p8")).toEqual([u1.id, u2.id, u5.id].sort());
  });

  it("0010: tutti ripartono da 0, i post esistenti restano come ricordo e non contano più", async () => {
    const [a, b, c] = [await newUser(), await newUser(), await newUser()];
    await befriend(a, b, c);
    const db = env.DB;
    const create = async (author: typeof a, target: string, v: string) =>
      (await author.post<{ post: Post }>("/posts", { targetUserId: target, body: "prima", proposedValue: v })).body.post;
    const old = await create(a, c.id, "500");
    await b.put(`/posts/${old.id}/aura`, { value: "300" });
    expect(await auraOf(c.id)).toBe("800");

    // azzeramento (la 0010 rieseguita: nuova stagione da adesso)
    await new Promise((r) => setTimeout(r, 5));
    await db.batch(queriesOf("0010").filter((q) => !q.includes("CREATE TABLE") && !q.includes("ALTER TABLE")).map((q) => db.prepare(q)));
    expect(await auraOf(c.id)).toBe("0");

    // dalla 2.2.0 il post vecchio non si vede più (nemmeno all'autore) e non si tocca, ma resta nel database
    for (const u of [a, b, c]) expect((await u.get(`/posts/${old.id}`)).status).toBe(404);
    expect((await b.get(`/posts/${old.id}/aura`)).status).toBe(404);
    expect((await b.put(`/posts/${old.id}/aura`, { value: "1" })).status).toBe(404);
    expect((await a.delete(`/posts/${old.id}`)).status).toBe(404);
    expect((await a.get<{ items: unknown[] }>("/feed")).body.items).toEqual([]);
    expect((await c.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(0);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM feed_posts WHERE id = ?").bind(old.id).first("n")).toBe(1);

    // si riparte con i post nuovi; storico e record contano solo da qui
    await new Promise((r) => setTimeout(r, 5));
    const fresh = await create(b, c.id, "70");
    expect(await auraOf(c.id)).toBe("70");
    const prof = (await a.get<{ history: Array<{ total: string }>; bestGain: { postId: string } | null }>(`/users/${c.id}/profile`)).body;
    expect(prof.history.map((h) => h.total)).toEqual(["0", "70"]);
    expect(prof.bestGain?.postId).toBe(fresh.id);
    expect((await c.get<{ pendingVotes: number }>("/me/summary")).body.pendingVotes).toBe(0);

    // il cron non somma niente dei post vecchi
    await runCron();
    expect(await auraOf(c.id)).toBe("70");
  });
});
