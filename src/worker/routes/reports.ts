import { Hono } from "hono";
import { reportSchema } from "../../shared/schemas";
import { ApiError } from "../lib/errors";
import { hitLimit } from "../lib/ratelimit";
import { readJson } from "../lib/validate";
import { createReport } from "../services/reports";
import type { AppEnv } from "../types";

/** POST /api/reports { kind, targetId, reason, note? } — segnala un post, un commento o una persona (dalla 2.16.0). */
export const reportRoutes = new Hono<AppEnv>();

reportRoutes.post("/", async (c) => {
  const me = c.get("user");
  if (await hitLimit(c.env.DB, `report:${me.id}`, 20, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const input = await readJson(c, reportSchema);
  const created = await createReport(c.env, me.id, { ...input, note: input.note ?? "" }, (p) => c.executionCtx.waitUntil(p));
  return c.json({ ok: true, created }, created ? 201 : 200);
});
