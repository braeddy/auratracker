import { useSyncExternalStore } from "react";

export type Theme = "auto" | "chiaro" | "scuro";
export type TextSize = 87.5 | 100 | 112.5 | 125;

/** Preferenze di questo dispositivo (salvate nel browser). */
export interface DevicePrefs {
  theme: Theme;
  textSize: TextSize;
  /** Effetto vetro: su Android parte spento (la sfocatura rallenta lo scorrimento). */
  glass: boolean;
  /** Mostra sempre i numeri dell'aura per esteso (2.500.000.000) invece che compatti (2,5 Mld). */
  fullNumbers: boolean;
  /** Riduce animazioni e transizioni. */
  reduceMotion: boolean;
}

const KEY = "aura:prefs";
const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
const DEFAULTS = (): DevicePrefs => ({ theme: "auto", textSize: 100, glass: !isAndroid(), fullNumbers: false, reduceMotion: false });
const SERVER_DEFAULTS = DEFAULTS();
const listeners = new Set<() => void>();

function read(): DevicePrefs {
  try {
    return { ...DEFAULTS(), ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<DevicePrefs>) };
  } catch {
    return DEFAULTS();
  }
}

let current: DevicePrefs = typeof window === "undefined" ? DEFAULTS() : read();

const darkQuery = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;

/** Il sistema chiede meno trasparenza o più contrasto: il vetro resta pieno qualunque sia la scelta. */
export function systemNoGlass() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more)").matches;
}

export function resolvedTheme(p: DevicePrefs = current): "chiaro" | "scuro" {
  return p.theme === "auto" ? (darkQuery?.matches ? "scuro" : "chiaro") : p.theme;
}

/** = --wall-base dei due temi, già risolto (la barra di stato non capisce color-mix). */
const THEME_COLOR = { chiaro: "#ebecf0", scuro: "#0e0d12" } as const;

function apply(p: DevicePrefs) {
  const html = document.documentElement;
  const tema = resolvedTheme(p);
  html.dataset.tema = tema;
  html.dataset.vetro = p.glass ? "si" : "no";
  html.style.fontSize = p.textSize === 100 ? "" : `${p.textSize}%`;
  html.classList.toggle("reduce-motion", p.reduceMotion);
  // la striscia dell'ora su iPhone prende il colore dello sfondo del tema
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_COLOR[tema]);
}

if (typeof window !== "undefined") {
  apply(current);
  darkQuery?.addEventListener("change", () => current.theme === "auto" && apply(current));
}

export function setPrefs(patch: Partial<DevicePrefs>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // archiviazione non disponibile (navigazione privata): vale fino alla chiusura
  }
  apply(current);
  listeners.forEach((l) => l());
}

export function usePrefs(): DevicePrefs {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => SERVER_DEFAULTS,
  );
}
