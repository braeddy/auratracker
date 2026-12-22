import { useQuery } from "@tanstack/react-query";
import type { InviteInfo } from "../shared/types";
import { get } from "./http";

/** L'indirizzo principale (dalla 2.10.5): si condivide sempre questo, anche dal vecchio workers.dev. */
export const APP_URL = "https://auratracker.it/";

/** Il tuo link d'invito (dalla 2.36.0), letto in anticipo: finché non c'è si condivide l'indirizzo del sito. */
export function useInviteUrl(userId: string): string {
  const q = useQuery({
    queryKey: ["my-invite", userId],
    queryFn: ({ signal }) => get<{ code: string }>("/me/invite", signal).then((r) => r.code),
    staleTime: Infinity,
  });
  return q.data ? `${APP_URL}i/${q.data}` : APP_URL;
}

export const inviteText = (username: string) => `Vieni su AuraTracker, il gioco dell'aura tra amici ✨ Aggiungimi: sono @${username}.`;

/** Chi ha mandato l'invito. Sotto «friends» così si aggiorna da solo dopo «Aggiungi»; cambia con l'accesso. */
export function useInvite(code: string, viewerId: string | null, enabled = true) {
  return useQuery({
    queryKey: ["friends", "invite", code, viewerId],
    queryFn: ({ signal }) => get<InviteInfo>(`/invite/${encodeURIComponent(code)}`, signal),
    enabled,
  });
}
