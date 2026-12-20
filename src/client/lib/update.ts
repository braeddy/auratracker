import { useQuery } from "@tanstack/react-query";
import { get } from "../../common/http";

/**
 * Aggiornamenti dell'app.
 * Perché serve: un'app aggiunta alla Home su iPhone resta in memoria e si riapre senza ricaricare la pagina,
 * quindi il browser non controlla mai se è uscita una versione nuova. Qui lo chiediamo noi al server.
 */
export interface LatestVersion {
  version: string;
  build: string;
}

export const fetchLatest = () => get<LatestVersion>("/version");

export const isOutdated = (latest?: LatestVersion | null) =>
  !!latest && import.meta.env.PROD && latest.build !== "dev" && latest.build !== __BUILD_TIME__;

/** Ultima versione pubblicata: controllata all'avvio, quando torni nell'app e ogni 30 minuti. */
export function useLatestVersion() {
  return useQuery({
    queryKey: ["version"],
    queryFn: fetchLatest,
    staleTime: 60_000,
    refetchInterval: 30 * 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
}

function waitForNewWorker(ms: number) {
  return new Promise<void>((resolve) => {
    if (!("serviceWorker" in navigator)) return resolve();
    const done = () => resolve();
    navigator.serviceWorker.addEventListener("controllerchange", done, { once: true });
    setTimeout(done, ms);
  });
}

/**
 * Porta l'app all'ultima versione: chiede al service worker di scaricarla, aspetta che prenda il controllo
 * e ricarica. Le notifiche push restano attive (il service worker non viene rimosso).
 * Niente svuotamento della cache: la pagina deve restare sempre disponibile anche offline.
 */
export async function applyUpdate() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.update().catch(() => {});
      // Una versione rimasta «in attesa» (versioni vecchie dell'app) viene attivata subito.
      reg.waiting?.postMessage({ type: "SKIP_WAITING" });
      if (reg.installing || reg.waiting) await waitForNewWorker(8000);
    }
  } finally {
    window.location.reload();
  }
}
