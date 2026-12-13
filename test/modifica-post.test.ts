import { describe, expect, it } from "vitest";
import type { Post } from "../src/shared/types";
import { approveMedia, auraOf, circle, createPost } from "./helpers";

function fakeMp4(size = 4096) {
  const b = new Uint8Array(size);
  b.set([0, 0, 0, 0x18], 0);
  b.set(new TextEncoder().encode("ftypisom"), 4);
  for (let i = 12; i < size; i++) b[i] = i % 251;
  return b;
}

describe("modificare il testo di un post (dalla 2.20.0)", () => {
  it("solo l'autore cambia il testo; aura e persone restano; il post dice «modificato»", async () => {
    const [a, b, c] = await circle(3);
    const post = await createPost(a!, c!.id, "40", { body: "prima" });
    expect(post.editedAt).toBeNull();
    await b!.put(`/posts/${post.id}/aura`, { value: "10" });

    // solo l'autore
    expect((await b!.patch(`/posts/${post.id}`, { body: "di b" })).status).toBe(403);
    expect((await c!.patch(`/posts/${post.id}`, { body: "di c" })).status).toBe(403);

    // lo stesso testo non segna «modificato»
    const same = await a!.patch<{ post: Post }>(`/posts/${post.id}`, { body: "  prima " });
    expect(same.status).toBe(200);
    expect(same.body.post.editedAt).toBeNull();

    const edited = await a!.patch<{ post: Post }>(`/posts/${post.id}`, { body: "  dopo  " });
    expect(edited.status).toBe(200);
    expect(edited.body.post.body).toBe("dopo");
    expect(edited.body.post.editedAt).toBeTypeOf("number");
    expect(edited.body.post.auraTotal).toBe("50");
    expect(await auraOf(c!.id)).toBe("50");
    expect((await b!.get<{ post: Post }>(`/posts/${post.id}`)).body.post.body).toBe("dopo");

    // vuoto no, se non c'è una foto o un video; e non oltre il limite
    expect((await a!.patch(`/posts/${post.id}`, { body: "   " })).status).toBe(400);
    expect((await a!.patch(`/posts/${post.id}`, { body: "x".repeat(501) })).status).toBe(400);

    // anche archiviato (lo vede solo l'autore); per gli altri resta 404
    await a!.put(`/posts/${post.id}/archivio`, { archived: true });
    expect((await a!.patch(`/posts/${post.id}`, { body: "nascosto" })).status).toBe(200);
    expect((await b!.patch(`/posts/${post.id}`, { body: "x" })).status).toBe(404);
  });

  it("con un video il testo si può togliere", async () => {
    const [a, , c] = await circle(3);
    const up = await a!.uploadRaw("/uploads", fakeMp4(), "video/mp4");
    const post = await createPost(a!, c!.id, "1", { body: "guarda", imageKey: up.body.key });
    // finché il post aspetta il sì sul video il testo serve (dalla 2.23.0)
    expect((await a!.patch(`/posts/${post.id}`, { body: "" })).status).toBe(400);
    await approveMedia(post, c!);
    const res = await a!.patch<{ post: Post }>(`/posts/${post.id}`, { body: "" });
    expect(res.status).toBe(200);
    expect(res.body.post.body).toBe("");
    expect(res.body.post.imageUrl).not.toBeNull();
  });
});
