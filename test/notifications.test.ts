import { describe, expect, it } from "vitest";
import type { AppNotification, GroupDetail, Page, Post } from "../src/shared/types";
import { newUser } from "./helpers";

describe("notifiche in-app", () => {
  it("nuovo post che ti riguarda, nuovo post da votare, votazione chiusa; conteggio non letti e lettura", async () => {
    const [a, b, c] = [await newUser(), await newUser(), await newUser()];
    const g = (await a.post<{ group: GroupDetail }>("/groups", { name: "Notifiche" })).body.group;
    await b.post(`/invites/${g.inviteCode}/join`);
    await c.post(`/invites/${g.inviteCode}/join`);
    const post = (await a.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: c.id, body: "x", proposedValue: "10" })).body.post;

    const nc = (await c.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nc.map((n) => n.type)).toEqual(["post_about_you"]);
    expect(nc[0]!.actor?.id).toBe(a.id);
    expect(nc[0]!.group?.name).toBe("Notifiche");
    const nb = (await b.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nb.map((n) => n.type)).toEqual(["vote_needed"]);
    expect((await a.get<Page<AppNotification>>("/notifications")).body.items).toHaveLength(0); // l'autore non si notifica

    await b.put(`/posts/${post.id}/vote`, { value: "20" }); // tutti hanno votato → chiusura
    const nc2 = (await c.get<Page<AppNotification>>("/notifications")).body.items;
    expect(nc2.map((n) => n.type)).toEqual(["vote_closed", "post_about_you"]);
    expect((await c.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(2);

    await c.post("/notifications/read", { ids: [nc2[0]!.id] });
    expect((await c.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(1);
    await c.post("/notifications/read", {});
    expect((await c.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(0);
    // Non si possono segnare le notifiche degli altri
    await a.post("/notifications/read", {});
    expect((await b.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(1);
  });

  it("chi esce dal gruppo non vede più le sue notifiche", async () => {
    const [a, b, c] = [await newUser(), await newUser(), await newUser()];
    const g = (await a.post<{ group: GroupDetail }>("/groups", { name: "Uscita" })).body.group;
    await b.post(`/invites/${g.inviteCode}/join`);
    await c.post(`/invites/${g.inviteCode}/join`);
    await a.post(`/groups/${g.id}/posts`, { targetUserId: c.id, body: "x", proposedValue: "10" });
    expect((await b.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(1);
    await b.delete(`/groups/${g.id}/members/${b.id}`);
    expect((await b.get<{ count: number }>("/notifications/unread-count")).body.count).toBe(0);
  });
});
