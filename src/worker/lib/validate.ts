import type { Context } from "hono";
import type { z } from "zod";
import { ApiError, zodToApiError } from "./errors";

/** Legge e valida il corpo JSON con uno schema Zod; errori → 400 con messaggio in italiano. */
export async function readJson<S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ApiError("BAD_REQUEST", "Il corpo della richiesta non è un JSON valido.");
  }
  return parse(schema, raw);
}

export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw zodToApiError(result.error);
  return result.data;
}
