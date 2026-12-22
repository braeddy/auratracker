import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { vi } from "vitest";

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

// Workers AI non c'è nei test: di base ogni foto è a posto (controllo-foto.test.ts prova gli altri casi).
vi.spyOn(env.AI, "run").mockImplementation((async () => ({ choices: [{ message: { content: '{"verdict":"ok","reason":"none"}' } }] })) as never);
