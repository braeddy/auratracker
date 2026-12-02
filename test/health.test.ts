import { SELF } from "cloudflare:test";
import { expect, it } from "vitest";

it("GET /api/health risponde ok", async () => {
  const res = await SELF.fetch("http://localhost/api/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});
