import { describe, expect, it } from "vitest";
import type { UserProfile } from "../src/shared/types";
import { newUser } from "./helpers";

describe("descrizione del profilo (dalla 2.31.0)", () => {
  it("si scrive, si pulisce, si vede anche nei profili privati e si toglie", async () => {
    const a = await newUser();
    const b = await newUser(); // non amico: vede il profilo privato
    expect((await a.get<UserProfile>(`/users/${a.id}/profile`)).body.bio).toBe("");

    const res = await a.patch<{ bio: string }>("/me", { bio: "  Amo il calcetto   \n\n\n\ne la pizza  " });
    expect(res.status).toBe(200);
    expect(res.body.bio).toBe("Amo il calcetto\n\ne la pizza");
    expect((await a.get<UserProfile>(`/users/${a.id}/profile`)).body.bio).toBe("Amo il calcetto\n\ne la pizza");
    const seen = (await b.get<UserProfile>(`/users/${a.id}/profile`)).body;
    expect(seen.isPrivate).toBe(true);
    expect(seen.bio).toBe("Amo il calcetto\n\ne la pizza");

    // le app vecchie mandano solo il nome: la descrizione resta
    expect((await a.patch("/me", { displayName: "Nuovo nome" })).status).toBe(200);
    const after = (await a.get<UserProfile>(`/users/${a.id}/profile`)).body;
    expect(after.user.displayName).toBe("Nuovo nome");
    expect(after.bio).toBe("Amo il calcetto\n\ne la pizza");

    expect((await a.patch("/me", { bio: "" })).status).toBe(200);
    expect((await a.get<UserProfile>(`/users/${a.id}/profile`)).body.bio).toBe("");
  });

  it("rifiuta descrizioni troppo lunghe, con troppe righe o offensive", async () => {
    const a = await newUser();
    expect((await a.patch("/me", { bio: "a".repeat(151) })).status).toBe(400);
    expect((await a.patch("/me", { bio: "uno\ndue\ntre\nquattro\ncinque" })).status).toBe(400);
    expect((await a.patch("/me", { bio: "porco dio" })).status).toBe(400);
    expect((await a.patch("/me", {})).status).toBe(400);
    expect((await a.patch("/me", { bio: "a".repeat(150) })).status).toBe(200);
  });
});
