import type { AdminBoard, AdminCommunity, AdminLabel, AdminOverview, AdminTask, AdminTaskStatus, AdminUserInfo, AdminUserRow, AdminUsers } from "@shared/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { del, get, patch, post } from "./api";

/**
 * Dashboard admin (dalla 0.9.0 dell'app): stesse API e stesse chiavi di src/client/api/admin.ts.
 * Per chi non è admin tutte le API rispondono 404 (la voce in «Modifica profilo» non compare: `useIsAdmin` in account.ts).
 */
export const adminKeys = {
  all: ["admin"] as const,
  overview: ["admin", "overview"] as const,
  users: ["admin", "users"] as const,
  search: (q: string) => ["admin", "search", q] as const,
  user: (username: string) => ["admin", "user", username] as const,
  community: ["admin", "community"] as const,
  board: ["admin", "board"] as const,
};

export function useAdminOverview() {
  return useQuery({ queryKey: adminKeys.overview, queryFn: ({ signal }) => get<AdminOverview>("/admin/overview", signal), refetchInterval: 5 * 60_000 });
}

export function useAdminUsers() {
  return useQuery({ queryKey: adminKeys.users, queryFn: ({ signal }) => get<AdminUsers>("/admin/users", signal) });
}

export function useAdminUserSearch(q: string) {
  const term = q.trim().replace(/^@/, "");
  return useQuery({
    queryKey: adminKeys.search(term),
    queryFn: ({ signal }) => get<{ users: Array<AdminUserRow & { aura: string }> }>(`/admin/users/search?q=${encodeURIComponent(term)}`, signal).then((r) => r.users),
    enabled: term.length >= 2,
    staleTime: 10_000,
  });
}

export function useAdminUser(username: string | null) {
  return useQuery({
    queryKey: adminKeys.user(username ?? ""),
    queryFn: ({ signal }) => get<{ user: AdminUserInfo }>(`/admin/users/${encodeURIComponent(username!)}`, signal).then((r) => r.user),
    enabled: username !== null,
  });
}

/** Badge «verificato» e accesso admin di una persona (dalla 0.25.0): cambiano nomi e profili ovunque, si ricarica tutto. */
export function useSetUserFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { username: string; flag: "verified" | "admin"; value: boolean }) =>
      post<{ ok: true }>(`/admin/users/${encodeURIComponent(v.username)}/${v.flag}`, { value: v.value }),
    onSettled: () => qc.invalidateQueries(),
  });
}

export function useAdminCommunity() {
  return useQuery({ queryKey: adminKeys.community, queryFn: ({ signal }) => get<AdminCommunity>("/admin/community", signal) });
}

export function useAdminBoard() {
  // La bacheca la cambia anche il bot su Telegram: si riallinea spesso.
  return useQuery({ queryKey: adminKeys.board, queryFn: ({ signal }) => get<AdminBoard>("/admin/board", signal), refetchInterval: 20_000 });
}

/** Le modifiche alla bacheca ricaricano la bacheca (le etichette contano le attività aperte). */
function useBoardMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => qc.invalidateQueries({ queryKey: adminKeys.board }) });
}

export const useCreateTask = () =>
  useBoardMutation((v: { title: string; priority: number; labelIds: number[] }) => post<{ task: AdminTask }>("/admin/board/tasks", v).then((r) => r.task));

export const useUpdateTask = () =>
  useBoardMutation(({ id, ...v }: { id: number; status?: AdminTaskStatus; title?: string; priority?: number; labelIds?: number[] }) =>
    patch<{ task: AdminTask }>(`/admin/board/tasks/${id}`, v).then((r) => r.task),
  );

export const useDeleteTask = () => useBoardMutation((id: number) => del<{ ok: true }>(`/admin/board/tasks/${id}`));

export const useCreateLabel = () =>
  useBoardMutation((v: { name: string; emoji?: string }) => post<{ label: AdminLabel }>("/admin/board/labels", v).then((r) => r.label));

export const useDeleteLabel = () => useBoardMutation((id: number) => del<{ ok: true }>(`/admin/board/labels/${id}`));
