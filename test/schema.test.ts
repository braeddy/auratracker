import { env } from "cloudflare:workers";
import { expect, it } from "vitest";

it("le migrazioni creano tutte le tabelle", async () => {
  const { results } = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations' ORDER BY name",
  ).all<{ name: string }>();
  expect(results.map((r) => r.name)).toEqual([
    "account_tokens", "admin_actions", "aura_events", "aura_history", "aura_ledger", "aura_seasons", "batch_guard", "close_friends", "comment_like_notifications", "comments", "device_push_tokens", "feed_comment_likes", "feed_comments", "feed_post_media", "feed_post_people", "feed_post_voters", "feed_posts", "feed_reactions", "feed_vote_shares", "feed_votes",
    "friend_notifications", "friendships", "group_members", "groups", "kanban_labels", "kanban_task_labels", "kanban_tasks", "login_attempts", "mention_notifications", "monitor_errors", "monitor_state", "notifications", "post_media_consents", "posts", "push_subscriptions",
    "reactions", "reports", "season_results", "sessions", "uploads", "user_blocks", "user_days", "user_notifications", "users", "votes",
  ]);
});

it("batch_guard annulla l'intero db.batch() quando la condizione è violata", async () => {
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO users (id, username, display_name, password_hash, password_salt, password_iterations, created_at) VALUES ('u1','luca','Luca','h','s',1,?)",
  ).bind(now).run();
  const guard = (cond: string) => env.DB.prepare(`INSERT INTO batch_guard (ok) SELECT NULL WHERE NOT (${cond})`);
  const rename = env.DB.prepare("UPDATE users SET display_name = 'Cambiato' WHERE id = 'u1'");

  await expect(env.DB.batch([rename, guard("1 = 0")])).rejects.toThrow();
  const after = await env.DB.prepare("SELECT display_name FROM users WHERE id='u1'").first<{ display_name: string }>();
  expect(after?.display_name).toBe("Luca");

  await env.DB.batch([rename, guard("1 = 1")]);
  const ok = await env.DB.prepare("SELECT display_name FROM users WHERE id='u1'").first<{ display_name: string }>();
  expect(ok?.display_name).toBe("Cambiato");
  expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM batch_guard").first<{ n: number }>())?.n).toBe(0);
});
