import { describe, expect, it } from "vitest";
import type { AppNotification, Page } from "../src/shared/types";
import { circle, createPost } from "./helpers";

describe("notifiche in-app", () => {
  it("nuovo post su di te, nuovo post su un amico da votare, votazione chiusa; conteggio non letti e lettura", async () => {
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

    await b!.put(`/posts/${post.id}/vote`, { value: "20" }); // tutti hanno votato → chiusura
    const nc2 = (await c!.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nc2.map((n) => n.type)).toEqual(["vote_closed", "post_about_you"]);
    expect((await a!.get<Page<AppNotification>>("/notifications")).body.items.map((n) => n.type)).toEqual(["vote_closed"]);
    expect((await c!.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(2);

    await c!.post("/notifications/read", { ids: [nc2[0]!.id] });
    expect((await c!.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(1);
    await c!.post("/notifications/read", {});
    expect((await c!.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(0);
    // Non si possono segnare le notifiche degli altri
    await a!.post("/notifications/read", { ids: nb.map((n) => n.id) });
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
