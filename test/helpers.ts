import { SELF } from "cloudflare:test";

/** Piccolo client HTTP per i test: tiene il cookie di sessione come un browser. */
export class Client {
  cookie = "";
  constructor(readonly ip = "10.0.0.1") {}

  async req<T = unknown>(method: string, path: string, body?: unknown) {
    const headers: Record<string, string> = { "cf-connecting-ip": this.ip, origin: "https://aura.test" };
    if (this.cookie) headers.cookie = this.cookie;
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await SELF.fetch(`https://aura.test/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) {
      const [pair] = set.split(";");
      this.cookie = pair!.endsWith("=") ? "" : pair!;
    }
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as T, headers: res.headers };
  }

  /** Invia un file in multipart (campo "file") e restituisce la risposta grezza. */
  async upload(path: string, bytes: Uint8Array, type = "image/png") {
    const form = new FormData();
    form.append("file", new File([bytes], "foto", { type }));
    const headers: Record<string, string> = { "cf-connecting-ip": this.ip, origin: "https://aura.test" };
    if (this.cookie) headers.cookie = this.cookie;
    const res = await SELF.fetch(`https://aura.test/api${path}`, { method: "POST", headers, body: form });
    const text = await res.text();
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* non JSON */
    }
    return { status: res.status, body: body as Record<string, unknown> & { key?: string; url?: string; user?: { avatarUrl: string | null } } };
  }

  /** Invia un corpo binario grezzo (per i video). */
  async uploadRaw(path: string, bytes: Uint8Array, type: string) {
    const headers: Record<string, string> = { "cf-connecting-ip": this.ip, origin: "https://aura.test", "content-type": type, "content-length": String(bytes.byteLength) };
    if (this.cookie) headers.cookie = this.cookie;
    const res = await SELF.fetch(`https://aura.test/api${path}`, { method: "POST", headers, body: bytes });
    return { status: res.status, body: (await res.json()) as { key?: string; error?: { message: string } } };
  }

  /** GET grezzo (per i file binari). */
  raw(path: string, extra: Record<string, string> = {}) {
    const headers: Record<string, string> = { "cf-connecting-ip": this.ip, ...extra };
    if (this.cookie) headers.cookie = this.cookie;
    return SELF.fetch(`https://aura.test${path}`, { headers });
  }

  get<T = unknown>(path: string) {
    return this.req<T>("GET", path);
  }
  post<T = unknown>(path: string, body?: unknown) {
    return this.req<T>("POST", path, body ?? {});
  }
  put<T = unknown>(path: string, body?: unknown) {
    return this.req<T>("PUT", path, body ?? {});
  }
  patch<T = unknown>(path: string, body?: unknown) {
    return this.req<T>("PATCH", path, body ?? {});
  }
  delete<T = unknown>(path: string, body?: unknown) {
    return this.req<T>("DELETE", path, body);
  }
}

let seq = 0;
/** Registra un nuovo utente e restituisce il client già loggato. */
export async function newUser(name?: string) {
  const username = name ?? `utente${++seq}_${Math.random().toString(36).slice(2, 7)}`;
  const c = new Client(`10.0.${seq % 250}.${(seq * 7) % 250}`);
  const res = await c.post<{ user: { id: string } }>("/auth/register", {
    username,
    displayName: username,
    password: "password-sicura",
  });
  if (res.status !== 201) throw new Error(`registrazione fallita: ${JSON.stringify(res.body)}`);
  return Object.assign(c, { id: res.body.user.id, username });
}

export type User = Awaited<ReturnType<typeof newUser>>;

/** Rende amici fra loro tutti gli utenti indicati (direttamente nel database: più veloce). */
export async function befriend(...users: Array<{ id: string }>) {
  const { env } = await import("cloudflare:workers");
  const now = Date.now();
  const stmts = [];
  for (let i = 0; i < users.length; i++) {
    for (let j = i + 1; j < users.length; j++) {
      const [a, b] = users[i]!.id < users[j]!.id ? [users[i]!.id, users[j]!.id] : [users[j]!.id, users[i]!.id];
      stmts.push(
        env.DB.prepare("INSERT OR IGNORE INTO friendships (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, 'accepted', ?, ?)").bind(
          a,
          b,
          a,
          now,
          now,
        ),
      );
    }
  }
  if (stmts.length) await env.DB.batch(stmts);
}

/** `n` utenti tutti amici fra loro. */
export async function circle(n: number): Promise<User[]> {
  const users: User[] = [];
  for (let i = 0; i < n; i++) users.push(await newUser());
  await befriend(...users);
  return users;
}

/** Pubblica un post (controlla che vada a buon fine). */
export async function createPost(author: User, targetId: string, proposedValue: string, extra: { body?: string; imageKey?: string } = {}) {
  const res = await author.post<{ post: import("../src/shared/types").Post; error?: unknown }>("/posts", {
    targetUserId: targetId,
    body: extra.body ?? "È successo qualcosa",
    proposedValue,
    ...(extra.imageKey ? { imageKey: extra.imageKey } : {}),
  });
  if (res.status !== 201) throw new Error(`post non creato (${res.status}): ${JSON.stringify(res.body)}`);
  return res.body.post;
}

/** Le persone del post approvano foto e video (dalla 2.23.0), così il post esce con i media. */
export async function approveMedia(post: { id: string }, ...people: User[]) {
  let last: import("../src/shared/types").Post | null = null;
  for (const u of people) {
    const res = await u.post<{ post: import("../src/shared/types").Post }>(`/posts/${post.id}/consenso`, { approve: true });
    if (res.status !== 200) throw new Error(`consenso non dato (${res.status}): ${JSON.stringify(res.body)}`);
    last = res.body.post;
  }
  return last!;
}

export async function auraOf(userId: string) {
  const { env } = await import("cloudflare:workers");
  return (await env.DB.prepare("SELECT aura FROM users WHERE id = ?").bind(userId).first<{ aura: string }>())!.aura;
}
