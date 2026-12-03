import { describe, expect, it } from "vitest";
import type { AppNotification, Page } from "../src/shared/types";
import { circle, createPost } from "./helpers";

describe("notifiche in-app", () => {
  it("nuovo post su di te, nuovo post su un amico a cui dare aura; conteggio non letti e lettura", async () => {
    const [a, b, c] = await circle(3);
    const post = await createPost(a!, c!.id, "10");

    const nc = (await c!.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nc.map((n) => n.type)).toEqual(["post_about_you"]);
    expect(nc[0]!.actor?.id).toBe(a!.id);
    expect(nc[0]!.postId).toBe(post.id);
    const nb = (await b!.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nb.map((n) => n.type)).toEqual(["vote_needed"]);
    expect(nb[0]!.target?.id).toBe(c!.id);
    expect((await a!.get<Page<AppNotification>>("/notifications")).body.items).toHaveLength(0); // l'autore non si notifica

    await b!.put(`/posts/${post.id}/aura`, { value: "20" });
    const nc2 = (await c!.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nc2.map((n) => n.type)).toEqual(["post_about_you"]); // niente più «votazione chiusa»
    await createPost(b!, c!.id, "5");
    expect((await c!.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(2);
    const nc3 = (await c!.get<Page<AppNotification>>("/notifications")).body.items;

    await c!.post("/notifications/read", { ids: [nc3[0]!.id] });
    expect((await c!.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(1);
    await c!.post("/notifications/read", {});
    expect((await c!.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(0);
    // Non si possono segnare le notifiche degli altri
    await a!.post("/notifications/read", { ids: nb.map((n) => n.id) });
    expect((await b!.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(1);
  });

  it("vedere un post (nel feed o aprendolo) segna lette solo le sue notifiche", async () => {
    const [a, b, c] = await circle(3);
    const p1 = await createPost(a!, c!.id, "10");
    const p2 = await createPost(a!, c!.id, "5");
    expect((await b!.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(2);
    await b!.post("/notifications/read", { postIds: [p1.id] });
    const nb = (await b!.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nb.map((n) => [n.postId, n.read])).toEqual([
      [p2.id, false],
      [p1.id, true],
    ]);
    // un elenco vuoto non segna niente; gli altri non toccano le mie notifiche
    await b!.post("/notifications/read", { postIds: [] });
    await a!.post("/notifications/read", { postIds: [p2.id] });
    expect((await b!.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(1);
  });

  it("le notifiche del post spariscono se il post viene eliminato", async () => {
    const [a, b, c] = await circle(3);
    const post = await createPost(a!, c!.id, "10");
    expect((await b!.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(1);
    await a!.delete(`/posts/${post.id}`);
    expect((await b!.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(0);
  });
});
