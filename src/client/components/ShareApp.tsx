import { useState } from "react";
import { useCurrentUser } from "../lib/currentUser";
import { shareOrCopy } from "../lib/share";
import { useToast } from "../lib/toast";
import { RowButton } from "./ui";

/**
 * Condivide il link dell'app (l'indirizzo base, dove chi non ha un account trova la presentazione)
 * con il foglio di condivisione del telefono; dove non c'è, copia il link negli appunti.
 */
export function useShareApp() {
  const me = useCurrentUser();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (busy) return;
    setBusy(true);
    const result = await shareOrCopy({
      title: "AuraTracker",
      text: `Vieni su AuraTracker, il gioco dell'aura tra amici ✨ Cercami come @${me.username}.`,
      url: `${window.location.origin}/`,
    });
    setBusy(false);
    if (result === "copied") toast({ message: "Link dell'app copiato" });
    if (result === "failed") toast({ message: "Non riesco a condividere il link. Riprova." });
  };
  return { share, busy };
}

/** Riga «Condividi il link dell'app», da mettere in un RowList. */
export function ShareAppRow({ detail = "Mandalo a chi non è ancora su AuraTracker" }: { detail?: string }) {
  const { share, busy } = useShareApp();
  return <RowButton onClick={() => void share()} disabled={busy} icon="📣" title="Condividi il link dell'app" detail={detail} />;
}
