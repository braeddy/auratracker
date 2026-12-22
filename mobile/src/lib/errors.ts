import { configureClientErrors, describeError, reportClientError, sendClientError } from "@common/client-errors";
import { readJson, writeItem, writeJson } from "@common/storage";
import type { ClientErrorInput } from "@shared/schemas";
import { Platform } from "react-native";
import { APP_VERSION } from "./changelog";
import { API_URL } from "./config";
import "./api";
import "./storage";

/**
 * Errori dell'app (dalla 0.32.0): quelli non previsti arrivano al team. Un errore che chiude l'app non fa in tempo a
 * partire: si scrive in un file e si manda all'avvio dopo. Copre il codice JavaScript; un arresto della parte nativa
 * si vede solo nei rapporti di Apple e Google.
 */
const PENDING = "aura:errore";

let screen = "/";
/** La schermata aperta, per sapere dove è successo (la aggiorna il layout principale). */
export function setErrorScreen(path: string) {
  screen = path;
}

type Handler = (error: unknown, isFatal?: boolean) => void;
const globals = globalThis as {
  ErrorUtils?: { getGlobalHandler: () => Handler; setGlobalHandler: (h: Handler) => void };
  HermesInternal?: {
    hasPromise?: () => boolean;
    enablePromiseRejectionTracker?: (o: { allRejections: boolean; onUnhandled: (id: number, err: unknown) => void }) => void;
  };
};

export function watchErrors() {
  configureClientErrors({
    source: "app",
    version: APP_VERSION,
    platform: `${Platform.OS === "ios" ? "iOS" : "Android"} ${Platform.Version}`,
    screen: () => screen,
    // In sviluppo gli errori sono di chi programma: mai mandarli al server vero.
    enabled: !__DEV__ || !API_URL.startsWith("https://auratracker.it"),
  });

  const pending = readJson(PENDING) as ClientErrorInput | null;
  if (pending) {
    // Si cancella solo quando è arrivato: senza rete ci riprova l'avvio dopo.
    void sendClientError(pending).then((ok) => ok && writeItem(PENDING, null));
  }

  const previous = globals.ErrorUtils?.getGlobalHandler();
  globals.ErrorUtils?.setGlobalHandler((error, isFatal) => {
    if (isFatal) {
      const input = describeError(error, true);
      if (input) {
        writeJson(PENDING, input);
        void sendClientError(input).then((ok) => ok && writeItem(PENDING, null));
      }
    } else reportClientError(error);
    previous?.(error, isFatal);
  });

  // In sviluppo le promesse le segue già React Native (LogBox).
  const hermes = globals.HermesInternal;
  if (!__DEV__ && hermes?.hasPromise?.()) {
    hermes.enablePromiseRejectionTracker?.({ allRejections: true, onUnhandled: (_id, err) => reportClientError(err) });
  }
}
