import { describe, expect, it } from "vitest";
import type { FriendSuggestion, GroupDetail } from "../src/shared/types";
import { befriend, newUser } from "./helpers";

const suggestionsOf = async (u: { get: <T>(p: string) => Promise<{ body: T }> }) =>
  (await u.get<{ suggestions: FriendSuggestion[] }>("/friends/suggestions")).body.suggestions;

describe("amici suggeriti", () => {
  it("propone gli amici degli amici, prima chi ne ha di più in comune", async () => {
    const me = await newUser("io_sugg");
    const luca = await newUser("luca_sugg");
    const anna = await newUser("anna_sugg");
    const marco = await newUser("marco_sugg"); // amico di luca e di anna: 2 in comune
    const sara = await newUser("sara_sugg"); // amica solo di luca: 1 in comune
    await befriend(me, luca);
    await befriend(me, anna);
    await befriend(marco, luca);
    await befriend(marco, anna);
    await befriend(sara, luca);

    const list = await suggestionsOf(me);
    expect(list.map((s) => [s.user.id, s.mutualCount])).toEqual([
      [marco.id, 2],
      [sara.id, 1],
    ]);
    expect(list[0]!.mutualFriends.map((u) => u.id).sort()).toEqual([anna.id, luca.id].sort());
    expect(list[1]!.mutualFriends.map((u) => u.id)).toEqual([luca.id]);
    // Mai te né i tuoi amici
    expect(list.some((s) => [me.id, luca.id, anna.id].includes(s.user.id))).toBe(false);
  });

  it("esclude chi ha già una richiesta in sospeso, e chi viene aggiunto sparisce", async () => {
    const me = await newUser();
    const amico = await newUser();
    const x = await newUser();
    const y = await newUser();
    await befriend(me, amico);
    await befriend(amico, x);
    await befriend(amico, y);
    expect((await suggestionsOf(me)).map((s) => s.user.id).sort()).toEqual([x.id, y.id].sort());

    await me.post(`/friends/${x.id}`); // richiesta inviata
    await y.post(`/friends/${me.id}`); // richiesta ricevuta
    expect(await suggestionsOf(me)).toEqual([]);
  });

  it("propone anche chi è nei tuoi gruppi, dopo gli amici in comune", async () => {
    const me = await newUser();
    const amico = await newUser();
    const fof = await newUser();
    const compagno = await newUser(); // solo nello stesso gruppo
    await befriend(me, amico);
    await befriend(amico, fof);
    const g = (await me.post<{ group: GroupDetail }>("/groups", { name: "Calcetto", description: "", emoji: "⚽" })).body.group;
    await compagno.post(`/invites/${g.inviteCode}/join`);

    const list = await suggestionsOf(me);
    expect(list.map((s) => s.user.id)).toEqual([fof.id, compagno.id]);
    expect([list[1]!.mutualCount, list[1]!.groupName]).toEqual([0, "Calcetto"]);
    expect(list[0]!.groupName).toBeNull();
  });

  it("senza amici né gruppi non c'è nessun suggerimento", async () => {
    expect(await suggestionsOf(await newUser())).toEqual([]);
  });
});
