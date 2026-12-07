import { router } from "expo-router";
import { useCallback } from "react";
import { useCurrentUser } from "./auth";

/**
 * Apre il profilo di una persona (i link `/u/:id` della webapp): il tuo è la scheda «Profilo», quello degli altri
 * si apre sopra le schede (`/u/[id]`), così indietro torna dove eri.
 */
export function useOpenProfile() {
  const me = useCurrentUser();
  return useCallback((userId: string) => (userId === me.id ? router.navigate("/profilo") : router.push(`/u/${userId}`)), [me.id]);
}
