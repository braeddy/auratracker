/**
 * Piccoli dati salvati solo su questo dispositivo (dalla 2.32.0, comuni a webapp e app): bozze, tutorial da vedere,
 * suggerimenti nascosti, annuncio già visto. Lettura e scrittura sincrone; ogni piattaforma dà il suo magazzino:
 * la webapp `localStorage` (src/client/main.tsx), l'app dei file (mobile/src/lib/storage.ts). Le chiavi sono quelle
 * di sempre della webapp (`aura:…`). Senza magazzino, o se non funziona, si tiene tutto in memoria finché l'app è aperta.
 */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const memory = new Map<string, string>();
let store: KeyValueStore = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => void memory.set(k, v),
  removeItem: (k) => void memory.delete(k),
};

export function configureStorage(next: KeyValueStore) {
  store = next;
}

export function readItem(key: string): string | null {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

/** false se non si è potuto salvare (spazio finito, navigazione privata…). */
export function writeItem(key: string, value: string | null): boolean {
  try {
    if (value === null) store.removeItem(key);
    else store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readJson(key: string): unknown {
  const raw = readItem(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export const writeJson = (key: string, value: unknown) => writeItem(key, JSON.stringify(value));

/** Un segno sì/no (tutorial da vedere, annuncio visto). */
export const readFlag = (key: string) => readItem(key) === "1";
export const writeFlag = (key: string, on: boolean) => writeItem(key, on ? "1" : null);
