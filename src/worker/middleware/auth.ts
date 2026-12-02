import { createMiddleware } from "hono/factory";
import { ApiError } from "../lib/errors";
import { loadSession } from "../lib/session";
import type { AppEnv } from "../types";

/** Carica l'utente dalla sessione; 401 se manca. */
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const user = await loadSession(c);
  if (!user) throw new ApiError("UNAUTHORIZED");
  c.set("user", user);
  await next();
});
