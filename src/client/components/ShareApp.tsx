import { useState } from "react";
import { inviteText, useInviteUrl } from "../../common/invites";
import { useCurrentUser } from "../lib/currentUser";
import { shareOrCopy } from "../lib/share";
import { useToast } from "../lib/toast";
import { RowButton } from "./ui";

/**
 * Condivide il tuo link d'invito (dalla 2.36.0, prima l'indirizzo del sito): chi lo apre ti trova già lì da aggiungere.
 * Parte con il foglio di condivisione del telefono; dove non c'è, copia il link negli appunti.
 */
export function useShareApp() {
  const me = useCurrentUser();
  const url = useInviteUrl(me.id);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (busy) return;
    setBusy(true);
    const result = await shareOrCopy({
      title: "AuraTracker",
      text: inviteText(me.username),
      url,
    });
    setBusy(false);
    if (result === "copied") toast({ message: "Link d'invito copiato" });
    if (result === "failed") toast({ message: "Non riesco a condividere il link. Riprova." });
  };
  return { share, busy };
}

/** Riga «Invita un amico», da mettere in un RowList. */
export function ShareAppRow({ detail = "Mandalo a chi non è ancora su AuraTracker" }: { detail?: string }) {
  const { share, busy } = useShareApp();
  return <RowButton onClick={() => void share()} disabled={busy} icon="📣" title="Invita un amico" detail={detail} />;
}
