import { describe, expect, it } from "vitest";
import type { FriendsOverview, FriendUser, GroupDetail, Page, Post } from "../src/shared/types";
import { newUser } from "./helpers";

const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
  (ch) => ch.charCodeAt(0),
);

describe("amicizie", () => {
  it("ricerca, richiesta, accettazione e rimozione", async () => {
    const a = await newUser();
    const b = await newUser();
    const found = (await a.get<{ users: FriendUser[] }>(`/users/search?q=${b.username.slice(0, 8)}`)).body.users;
    expect(found.find((f) => f.user.id === b.id)?.status).toBe("none");
    expect(found.some((f) => f.user.id === a.id)).toBe(false); // mai sé stessi
    expect((await a.get<{ users: FriendUser[] }>("/users/search?q=x")).body.users).toEqual([]); // troppo corta

    expect((await a.post<{ status: string }>(`/friends/${b.id}`)).body.status).toBe("outgoing");
    expect((await b.get<FriendsOverview>("/friends")).body.incoming.map((u) => u.id)).toEqual([a.id]);
    expect((await b.get<{ users: FriendUser[] }>(`/users/search?q=${a.username.slice(0, 8)}`)).body.users.find((f) => f.user.id === a.id)?.status).toBe("incoming");

    expect((await b.post<{ status: string }>(`/friends/${a.id}`)).body.status).toBe("friends"); // accetta
    expect((await a.get<FriendsOverview>("/friends")).body.friends.map((u) => u.id)).toEqual([b.id]);

    expect((await a.delete(`/friends/${b.id}`)).status).toBe(200);
    expect((await b.get<FriendsOverview>("/friends")).body.friends).toEqual([]);
    expect((await a.post(`/friends/${a.id}`)).status).toBe(400);
  });

  it("la ricerca non si fa ingannare da % e _", async () => {
    const a = await newUser();
    expect((await a.get<{ users: FriendUser[] }>("/users/search?q=%25%25")).body.users).toEqual([]);
  });

  it("nella Home vedo i post sui miei amici anche di gruppi dove non sono: solo lettura, voti segreti, foto visibile", async () => {
    const [x, y, z, me, stranger] = [await newUser(), await newUser(), await newUser(), await newUser(), await newUser()];
    // gruppo di x, y, z: io non ne faccio parte
    const g = (await x.post<{ group: GroupDetail }>("/groups", { name: "Altro gruppo" })).body.group;
    await y.post(`/invites/${g.inviteCode}/join`);
    await z.post(`/invites/${g.inviteCode}/join`);
    // io e z siamo amici
    await me.post(`/friends/${z.id}`);
    await z.post(`/friends/${me.id}`);

    const key = (await x.upload(`/uploads?groupId=${g.id}`, PNG)).body.key!;
    const open = (await x.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: z.id, body: "aperto", proposedValue: "777", imageKey: key })).body.post;
    const closed = (await x.post<{ post: Post }>(`/groups/${g.id}/posts`, { targetUserId: z.id, body: "chiuso", proposedValue: "100" })).body.post;
    await y.put(`/posts/${closed.id}/vote`, { value: "300" });
    await x.post(`/groups/${g.id}/posts`, { targetUserId: y.id, body: "non su un mio amico", proposedValue: "1" });

    const feed = (await me.get<Page<Post> & { groups: Record<string, { name: string }> }>("/feed")).body;
    expect(feed.items.map((p) => p.body).sort()).toEqual(["aperto", "chiuso"]);
    expect(feed.groups[g.id]?.name).toBe("Altro gruppo");
    const o = feed.items.find((p) => p.id === open.id)!;
    expect([o.inMyGroup, o.canVote, o.proposedValue, o.result, o.myVote]).toEqual([false, false, null, null, null]);
    expect(JSON.stringify(o)).not.toContain("777");
    const c = feed.items.find((p) => p.id === closed.id)!;
    expect(c.result?.avg).toBe("200");

    // foto: visibile all'amico, non agli estranei
    const res = await me.raw(o.imageUrl!);
    expect(res.status).toBe(200);
    await res.body?.cancel();
    const r403 = await stranger.raw(o.imageUrl!);
    expect(r403.status).toBe(403);
    await r403.body?.cancel();

    // ma non posso votare, aprire il post del gruppo o vedere i voti
    expect((await me.put(`/posts/${open.id}/vote`, { value: "1" })).status).toBe(403);
    expect((await me.get(`/posts/${open.id}`)).status).toBe(403);
    expect((await me.get(`/posts/${closed.id}/votes`)).status).toBe(403);
    expect((await stranger.get<Page<Post>>("/feed")).body.items).toEqual([]);
  });
});
