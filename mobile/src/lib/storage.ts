import { configureStorage } from "@common/storage";
import { File, Paths } from "expo-file-system";

/**
 * Il magazzino dei dati locali comuni (src/common/storage.ts, dall'app 0.28.0): file nei documenti dell'app, con i
 * nomi di sempre, così bozze, tutorial, suggerimenti nascosti e annuncio già salvati restano dopo l'aggiornamento.
 * I segni sì/no sono file vuoti: conta solo che ci siano. Una chiave senza nome di file resta in memoria.
 */
const safe = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, "");

type Target = { name: string; flag: boolean };

function target(key: string): Target | null {
  if (key === "aura:suggerimenti-nascosti") return { name: "suggerimenti-nascosti.json", flag: false };
  let m = /^aura:bozza:(.+)$/.exec(key);
  if (m) return { name: `bozza-${safe(m[1]!)}.json`, flag: false };
  m = /^aura:tutorial:da-vedere:(.+)$/.exec(key);
  if (m) return { name: `tutorial-da-vedere-${safe(m[1]!)}`, flag: true };
  m = /^aura:annuncio:(.+)$/.exec(key);
  if (m) return { name: `annuncio-visto-${m[1]!}`, flag: true };
  // dalla 0.32.0: l'errore che ha chiuso l'app e l'invito aperto prima dell'accesso
  if (key === "aura:errore") return { name: "errore.json", flag: false };
  if (key === "aura:invito") return { name: "invito.txt", flag: false };
  return null;
}

const memory = new Map<string, string>();

configureStorage({
  getItem(key) {
    const t = target(key);
    if (!t) return memory.get(key) ?? null;
    const f = new File(Paths.document, t.name);
    if (!f.exists) return null;
    return t.flag ? "1" : f.textSync();
  },
  setItem(key, value) {
    const t = target(key);
    if (!t) return void memory.set(key, value);
    const f = new File(Paths.document, t.name);
    if (!f.exists) f.create();
    if (!t.flag) f.write(value);
  },
  removeItem(key) {
    const t = target(key);
    if (!t) return void memory.delete(key);
    const f = new File(Paths.document, t.name);
    if (f.exists) f.delete();
  },
});
