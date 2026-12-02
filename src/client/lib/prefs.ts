import { useSyncExternalStore } from "react";

/** Preferenze di questo dispositivo (salvate nel browser). */
export interface DevicePrefs {
  /** Mostra sempre i numeri dell'aura per esteso (2.500.000.000) invece che compatti (2,5 Mld). */
  fullNumbers: boolean;
  /** Riduce animazioni e transizioni. */
  reduceMotion: boolean;
}

const KEY = "aura:prefs";
const DEFAULTS: DevicePrefs = { fullNumbers: false, reduceMotion: false };
const listeners = new Set<() => void>();

function read(): DevicePrefs {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<DevicePrefs>) };
  } catch {
    return DEFAULTS;
  }
}

let current = typeof window === "undefined" ? DEFAULTS : read();

function apply(p: DevicePrefs) {
  document.documentElement.classList.toggle("reduce-motion", p.reduceMotion);
}
if (typeof window !== "undefined") apply(current);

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
    () => DEFAULTS,
  );
}
