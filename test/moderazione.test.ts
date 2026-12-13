import { describe, expect, it } from "vitest";
import { findOffense } from "../src/shared/moderation";
import { Client, circle, createPost } from "./helpers";

type Err = { error: { code: string; message: string; fields?: Record<string, string> } };

describe("filtro dei testi offensivi (dalla 2.24.0)", () => {
  it("riconosce insulti d'odio, sessuali, minacce e bestemmie, anche scritti per aggirarlo", () => {
    for (const t of ["sei un frocio", "F R O C I O", "fr0ci0ooo", "f.r.o.c.i.o!", "sporco n3gro", "negro di merda"]) expect(findOffense(t), t).toBe("hate");
    for (const t of ["sei una puttana", "brutta troia", "zoccola"]) expect(findOffense(t), t).toBe("sexual");
    for (const t of ["ti ammazzo domani", "spero che tu muoia", "suicidati", "kys"]) expect(findOffense(t), t).toBe("threat");
    for (const t of ["porco dio", "Dio cane!!", "porcodio"]) expect(findOffense(t), t).toBe("blasphemy");
  });

  it("lascia passare parolacce generiche e parole innocue che somigliano agli insulti", () => {
    for (const t of [
      "che cazzo dici stronzo",
      "vaffanculo",
      "che puttanata",
      "Negroni sbagliato",
      "cavallo di Troia",
      "ti spari un film?",
      "siamo ammazzati di lavoro",
      "muoio dal ridere",
      "zoccolo duro",
      "Marco Negri ha vinto",
      "sono stato in Mongolia",
      "Il Dio della pizza",
    ])
      expect(findOffense(t), t).toBeNull();
  });

  it("nei nomi passano le parole che sono anche cognomi", () => {
    expect(findOffense("Luca Troia", { name: true })).toBeNull();
    expect(findOffense("Luca Troia")).toBe("sexual");
    expect(findOffense("frocio", { name: true })).toBe("hate");
  });

  it("il server rifiuta post, modifiche e commenti offensivi con un messaggio chiaro", async () => {
    const [a, b] = await circle(2);
    const res = await a!.post<Err>("/posts", { targetUserIds: [b!.id], body: "sei un frocio", proposedValue: "10" });
    expect(res.status).toBe(400);
    expect(res.body.error.fields?.body).toMatch(/^Il testo non può uscire così: niente insulti razzisti/);

    const post = await createPost(a!, b!.id, "10", { body: "pulito" });
    const edit = await a!.patch<Err>(`/posts/${post.id}`, { body: "porco dio" });
    expect(edit.status).toBe(400);
    expect(edit.body.error.message).toMatch(/bestemmie/);

    const comment = await b!.post<Err>(`/posts/${post.id}/comments`, { body: "ti ammazzo" });
    expect(comment.status).toBe(400);
    expect(comment.body.error.message).toMatch(/^Il commento non può uscire così: niente minacce/);
    expect((await b!.post(`/posts/${post.id}/comments`, { body: "che cazzo, bravo!" })).status).toBe(201);
  });

  it("nomi e username: registrazione, cambio nome e controllo dello username", async () => {
    const c = new Client("10.9.9.9");
    const reg = await c.post<Err>("/auth/register", { username: "porcodio", displayName: "Ciao", password: "password-sicura" });
    expect(reg.status).toBe(400);
    expect(reg.body.error.fields?.username).toMatch(/^L'username non può uscire così/);

    const [a] = await circle(1);
    const name = await a!.patch<Err>("/me", { displayName: "Lo Zoccolone" });
    expect(name.status).toBe(400);
    expect(name.body.error.fields?.displayName).toMatch(/^Il nome non può uscire così/);
    expect((await a!.patch("/me", { displayName: "Luca Troia" })).status).toBe(200);

    const check = await a!.get<{ available: boolean; error?: string }>("/me/username-available?u=frocione_99");
    expect(check.body.available).toBe(false);
    expect(check.body.error).toMatch(/non può uscire così/);
  });
});
