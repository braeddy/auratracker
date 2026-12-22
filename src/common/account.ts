import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AccountEmail } from "../shared/types";
import { get, post } from "./http";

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

// --- Password ed email (dalla 2.35.0 e dall'app 0.31.0) ---

const emailKey = ["account-email"] as const;

/** La tua email (confermata o in attesa). Si rilegge tornando nell'app: la conferma avviene dal link, nel browser. */
export function useAccountEmail() {
  return useQuery({ queryKey: emailKey, queryFn: ({ signal }) => get<AccountEmail>("/me/email", signal), staleTime: 0 });
}

export function useSetEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; password: string }) => post<AccountEmail>("/me/email", input),
    onSuccess: (data) => qc.setQueryData(emailKey, data),
  });
}

export function useRemoveEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => post<AccountEmail>("/me/email/remove", { password }),
    onSuccess: (data) => qc.setQueryData(emailKey, data),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) => post<{ ok: true }>("/me/password", input),
  });
}

/** «Password dimenticata»: la risposta è uguale anche se l'account non c'è o non ha un'email. */
export function useForgotPassword() {
  return useMutation({ mutationFn: (identifier: string) => post<{ ok: true }>("/auth/forgot", { identifier }) });
}

/** Le due pagine aperte dai link delle email (solo nel browser). */
export function useResetPassword() {
  return useMutation({ mutationFn: (input: { token: string; password: string }) => post<{ ok: true }>("/auth/reset", input) });
}
export function useConfirmEmail() {
  return useMutation({ mutationFn: (token: string) => post<{ ok: true }>("/auth/confirm-email", { token }) });
}
