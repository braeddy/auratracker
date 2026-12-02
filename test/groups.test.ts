import { describe, expect, it } from "vitest";
import type { GroupDetail, GroupSummary, InvitePreview, Member } from "../src/shared/types";
import { newUser } from "./helpers";

async function createGroup(owner: Awaited<ReturnType<typeof newUser>>, name = "Amici") {
  const res = await owner.post<{ group: GroupDetail }>("/groups", { name, description: "Il gruppo", emoji: "🔥" });
  expect(res.status).toBe(201);
  return res.body.group;
}

describe("gruppi e inviti", () => {
  it("chi crea il gruppo è admin, con aura 0 e un codice invito di 6 caratteri", async () => {
    const a = await newUser();
    const g = await createGroup(a);
    expect(g.role).toBe("admin");
    expect(g.myAura).toBe("0");
    expect(g.inviteCode).toMatch(/^[A-Z0-9]{6}$/);
    const list = await a.get<{ groups: GroupSummary[] }>("/groups");
    expect(list.body.groups.map((x) => x.id)).toEqual([g.id]);
  });

  it("anteprima e ingresso con codice; i non membri non vedono il gruppo", async () => {
    const a = await newUser();
    const b = await newUser();
    const g = await createGroup(a);

    expect((await b.get(`/groups/${g.id}`)).status).toBe(403);
    expect((await b.get(`/groups/${g.id}/members`)).status).toBe(403);

    const preview = await b.get<InvitePreview>(`/invites/${g.inviteCode.toLowerCase()}`);
    expect(preview.body.group.name).toBe("Amici");
    expect(preview.body.alreadyMember).toBe(false);

    const join = await b.post<{ group: GroupDetail }>(`/invites/${g.inviteCode}/join`);
    expect(join.status).toBe(200);
    expect(join.body.group.role).toBe("member");
    // Idempotente
    expect((await b.post(`/invites/${g.inviteCode}/join`)).status).toBe(200);
    const members = await a.get<{ members: Member[] }>(`/groups/${g.id}/members`);
    expect(members.body.members).toHaveLength(2);

    expect((await b.get("/invites/ZZZZZZ")).status).toBe(404);
  });

  it("solo l'admin rigenera il codice; il vecchio smette di funzionare", async () => {
    const a = await newUser();
    const b = await newUser();
    const g = await createGroup(a);
    await b.post(`/invites/${g.inviteCode}/join`);

    expect((await b.post(`/groups/${g.id}/invite-code`)).status).toBe(403);
    const regen = await a.post<{ inviteCode: string }>(`/groups/${g.id}/invite-code`);
    expect(regen.body.inviteCode).not.toBe(g.inviteCode);

    const c = await newUser();
    expect((await c.post(`/invites/${g.inviteCode}/join`)).status).toBe(404);
    expect((await c.post(`/invites/${regen.body.inviteCode}/join`)).status).toBe(200);
  });

  it("l'admin promuove e rimuove membri; un membro non può", async () => {
    const a = await newUser();
    const b = await newUser();
    const c = await newUser();
    const g = await createGroup(a);
    await b.post(`/invites/${g.inviteCode}/join`);
    await c.post(`/invites/${g.inviteCode}/join`);

    expect((await b.delete(`/groups/${g.id}/members/${c.id}`)).status).toBe(403);
    expect((await a.patch(`/groups/${g.id}/members/${b.id}`, { role: "admin" })).status).toBe(200);
    expect((await b.delete(`/groups/${g.id}/members/${c.id}`)).status).toBe(200);
    expect((await c.get(`/groups/${g.id}`)).status).toBe(403);
  });

  it("uscita dal gruppo: se esce l'unico admin, diventa admin il membro più anziano; l'ultimo elimina il gruppo", async () => {
    const a = await newUser();
    const b = await newUser();
    const g = await createGroup(a);
    await b.post(`/invites/${g.inviteCode}/join`);

    expect((await a.delete(`/groups/${g.id}/members/${a.id}`)).status).toBe(200);
    expect((await b.get<{ group: GroupDetail }>(`/groups/${g.id}`)).body.group.role).toBe("admin");

    const last = await b.delete<{ groupDeleted: boolean }>(`/groups/${g.id}/members/${b.id}`);
    expect(last.body.groupDeleted).toBe(true);
  });

  it("l'unico admin non può declassarsi", async () => {
    const a = await newUser();
    const g = await createGroup(a);
    expect((await a.patch(`/groups/${g.id}/members/${a.id}`, { role: "member" })).status).toBe(409);
  });

  it("valida nome del gruppo e codice", async () => {
    const a = await newUser();
    expect((await a.post("/groups", { name: "" })).status).toBe(400);
    expect((await a.get("/invites/abc")).status).toBe(400);
  });
});
