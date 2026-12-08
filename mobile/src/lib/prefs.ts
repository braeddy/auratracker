import { File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";
import { Appearance, Platform } from "react-native";

export type Theme = "auto" | "chiaro" | "scuro";
export type TextSize = 87.5 | 100 | 112.5 | 125;

/**
 * Preferenze di questo telefono, come `DevicePrefs` della webapp (src/client/lib/prefs.ts): tema, grandezza del
 * testo, effetto vetro, numeri per esteso, meno animazioni. Stanno in un file dell'app, non sul server.
 */
export interface DevicePrefs {
  theme: Theme;
  textSize: TextSize;
  /** Effetto vetro: su Android parte spento (la sfocatura rallenta lo scorrimento), come nella webapp. */
  glass: boolean;
  /** I numeri dell'aura per esteso (2.500.000.000) invece che compatti (2,5 Mld). */
  fullNumbers: boolean;
  /** Niente movimenti (la pillola della barra in basso salta invece di scivolare). */
  reduceMotion: boolean;
}

const DEFAULTS: DevicePrefs = { theme: "auto", textSize: 100, glass: Platform.OS !== "android", fullNumbers: false, reduceMotion: false };
const prefsFile = () => new File(Paths.document, "preferenze.json");
const listeners = new Set<() => void>();

function read(): DevicePrefs {
  try {
    const f = prefsFile();
    if (!f.exists) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(f.textSync()) as Partial<DevicePrefs>) };
  } catch {
    return DEFAULTS;
  }
}

let current: DevicePrefs = read();

/** Il tema scelto vale per tutta l'app: `useColorScheme` (e quindi `useColors`) lo segue. */
function applyTheme(p: DevicePrefs) {
  Appearance.setColorScheme(p.theme === "auto" ? "unspecified" : p.theme === "scuro" ? "dark" : "light");
}
applyTheme(current);

export function getPrefs() {
  return current;
}

export function setPrefs(patch: Partial<DevicePrefs>) {
  current = { ...current, ...patch };
  if (patch.theme) applyTheme(current);
  try {
    const f = prefsFile();
    if (!f.exists) f.create();
    f.write(JSON.stringify(current));
  } catch {
    // resta valida finché l'app è aperta
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function usePrefs(): DevicePrefs {
  return useSyncExternalStore(subscribe, getPrefs);
}
