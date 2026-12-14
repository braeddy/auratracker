import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdminBoard, AdminCommunity, AdminLabel, AdminOverview, AdminTask, AdminTaskStatus, AdminUserInfo, AdminUserRow, AdminUsers } from "../../shared/types";
import { ApiError, del, get, patch, post } from "./client";

/** Dashboard admin (dalla 2.8.0). Per chi non è admin tutte le API rispondono 404. */
export const adminKeys = {
  all: ["admin"] as const,
  access: ["admin", "access"] as const,
  overview: ["admin", "overview"] as const,
  users: ["admin", "users"] as const,
  search: (q: string) => ["admin", "search", q] as const,
  user: (username: string) => ["admin", "user", username] as const,
  community: ["admin", "community"] as const,
  board: ["admin", "board"] as const,
};

/** data: true solo per gli admin; per tutti gli altri false (la voce nel menu non compare). */
export function useAdminAccess() {
  return useQuery({
    queryKey: adminKeys.access,
    queryFn: ({ signal }) =>
      get<{ admin: boolean }>("/admin/access", signal).then(
        (r) => r.admin,
        (err: unknown) => {
          if (err instanceof ApiError && err.status === 404) return false;
          throw err;
        },
      ),
    staleTime: 10 * 60_000,
    retry: false,
  });
}

export const useIsAdmin = () => useAdminAccess().data === true;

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

/**
 * Badge «verificato» e accesso alla dashboard (dalla 2.29.0). Ricarica tutto: il badge compare in feed, profili,
 * classifica e amici, e il team cambia anche nella bacheca.
 */
export function useSetUserFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ username, flag, value }: { username: string; flag: "verified" | "admin"; value: boolean }) =>
      post<{ ok: true }>(`/admin/users/${encodeURIComponent(username)}/${flag}`, { value }),
    onSettled: () => qc.invalidateQueries(),
  });
}
