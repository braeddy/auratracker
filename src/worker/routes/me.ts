import { Hono } from "hono";
import { updateMeSchema } from "../../shared/schemas";
import { readJson } from "../lib/validate";
import type { AppEnv } from "../types";

export const meRoutes = new Hono<AppEnv>();

meRoutes.get("/", (c) => {
  const { sessionId: _s, ...user } = c.get("user");
  return c.json({ user });
});

meRoutes.patch("/", async (c) => {
  const input = await readJson(c, updateMeSchema);
  const { sessionId: _s, ...user } = c.get("user");
  await c.env.DB.prepare("UPDATE users SET display_name = ? WHERE id = ?").bind(input.displayName, user.id).run();
  return c.json({ user: { ...user, displayName: input.displayName } });
});
