import { readItem, writeItem } from "@common/storage";

const KEY = "aura:invito";

/** L'invito aperto prima dell'accesso (dalla 0.32.0): si ritrova dopo «Accedi» o «Registrati», una volta sola. */
export function savePendingInvite(code: string) {
  writeItem(KEY, code);
}

export function takePendingInvite(): string | null {
  const code = readItem(KEY);
  if (code) writeItem(KEY, null);
  return code || null;
}
