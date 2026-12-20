import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LoginInput, RegisterInput } from "../../shared/schemas";
import type { UserPublic } from "../../shared/types";
import { ApiError, get, patch, post } from "./client";
import { markAnnouncementSeen } from "../components/Announcement";
import { markTutorialPending } from "../lib/tutorial";

export const meKey = ["me"] as const;

/**
 * Cambio di utente: elimina la cache di tutto tranne "me" e aggiorna "me".
 * (queryClient.clear() staccherebbe gli observer già montati di "me", che non vedrebbero l'aggiornamento.)
 */
function switchUser(qc: ReturnType<typeof useQueryClient>, user: UserPublic | null) {
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== meKey[0] });
  qc.setQueryData(meKey, user);
}

export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: async ({ signal }) => {
      try {
        return (await get<{ user: UserPublic }>("/me", signal)).user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: 5 * 60_000,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => post<{ user: UserPublic }>("/auth/login", input),
    onSuccess: ({ user }) => switchUser(qc, user),
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => post<{ user: UserPublic }>("/auth/register", input),
    onSuccess: ({ user }) => {
      // account nuovo: il tutorial si apre da solo appena si entra
      markTutorialPending(user.id);
      markAnnouncementSeen();
      switchUser(qc, user);
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => post("/auth/logout"),
    onSettled: () => switchUser(qc, null),
  });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    // nome e descrizione del profilo (dalla 2.31.0) insieme
    mutationFn: (input: { displayName: string; bio: string }) => patch<{ user: UserPublic; bio?: string }>("/me", input),
    onSuccess: ({ user }) => {
      qc.setQueryData(meKey, user);
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "me" });
    },
  });
}

/** Mentre si scrive il nuovo username (dalla 2.11.0): formato giusto e libero? */
export function useUsernameAvailable(username: string) {
  const u = username.trim();
  return useQuery({
    queryKey: ["username-available", u],
    queryFn: ({ signal }) => get<{ available: boolean; error?: string }>(`/me/username-available?u=${encodeURIComponent(u)}`, signal),
    enabled: u.length > 0,
    staleTime: 10_000,
  });
}

/** Cambia lo username, confermato con la password (dalla 2.11.0). */
export function useChangeUsername() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { username: string; password: string }) => post<{ user: UserPublic }>("/me/username", input),
    onSuccess: ({ user }) => {
      qc.setQueryData(meKey, user);
      // lo username compare in amici, profili, classifica…
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== meKey[0] });
    },
  });
}

/**
 * Elimina l'account (dalla 2.15.0). Dopo, la sessione non c'è più: chi chiama ricarica la pagina su «/»
 * (la landing), così non resta niente in memoria (cache, feed, notifiche).
 */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: (password: string) => post<{ ok: true }>("/me/delete", { password }),
  });
}
