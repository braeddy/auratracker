import type { ReportInput } from "@shared/schemas";
import type { AdminReport, UserPublic } from "@shared/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminKeys } from "./admin";
import { del, get, post } from "./api";
import { friendKeys } from "./friends";

/** Segnalazioni e blocchi (dalla 0.11.0 dell'app): stesse API e chiavi di src/client/api/reports.ts. */
export const blockKeys = { list: ["blocked"] as const };

export function useReport() {
  return useMutation({ mutationFn: (input: ReportInput) => post<{ ok: true; created: boolean }>("/reports", input) });
}

/** Blocca o sblocca: cambiano amici, feed, profili, post, notifiche e classifica. */
export function useBlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, block }: { userId: string; block: boolean }) =>
      block ? post<{ ok: true }>(`/users/${userId}/block`) : del<{ ok: true }>(`/users/${userId}/block`),
    onSuccess: () => {
      for (const key of [friendKeys.all, blockKeys.list, ["feed"], ["profile"], ["post"], ["notifications"], ["leaderboard"]])
        void qc.invalidateQueries({ queryKey: key });
    },
  });
}

export function useBlockedUsers() {
  return useQuery({ queryKey: blockKeys.list, queryFn: ({ signal }) => get<{ users: UserPublic[] }>("/users/blocked", signal).then((r) => r.users) });
}

export const reportKeys = { list: (open: boolean) => ["admin", "reports", open ? "aperte" : "chiuse"] as const };

export function useAdminReports(open: boolean) {
  return useQuery({
    queryKey: reportKeys.list(open),
    queryFn: ({ signal }) => get<{ reports: AdminReport[] }>(`/admin/reports?stato=${open ? "aperte" : "chiuse"}`, signal).then((r) => r.reports),
    refetchInterval: 60_000,
  });
}

export function useResolveReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "remove" | "delete_account" | "dismiss" }) => post<{ ok: true }>(`/admin/reports/${id}`, { action }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminKeys.all });
      void qc.invalidateQueries({ queryKey: ["feed"] });
    },
  });
}
