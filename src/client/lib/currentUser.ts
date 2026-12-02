import { createContext, useContext } from "react";
import type { UserPublic } from "../../shared/types";

/** Utente loggato, fornito da <RequireAuth>: dentro le rotte protette non è mai null. */
export const CurrentUserContext = createContext<UserPublic | null>(null);

export function useCurrentUser(): UserPublic {
  const user = useContext(CurrentUserContext);
  if (!user) throw new Error("useCurrentUser usato fuori da <RequireAuth>");
  return user;
}
