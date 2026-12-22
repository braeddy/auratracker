import { describeError as describe } from "../shared/client-errors";
import type { ClientErrorInput } from "../shared/schemas";
import { ApiError, post } from "./http";

export { configureClientErrors } from "../shared/client-errors";

/** Come in `src/shared/client-errors.ts`, senza gli errori dell'API e della rete: il server conosce già i suoi. */
export function describeError(err: unknown, fatal = false): ClientErrorInput | null {
  return err instanceof ApiError ? null : describe(err, fatal);
}

/** Manda l'errore; true se è arrivato, o se il server lo rifiuta e riprovare non serve. Non lancia mai. */
export async function sendClientError(input: ClientErrorInput): Promise<boolean> {
  try {
    await post("/client-error", input);
    return true;
  } catch (err) {
    return err instanceof ApiError && err.status === 400;
  }
}

export function reportClientError(err: unknown) {
  const input = describeError(err);
  if (input) void sendClientError(input);
}
