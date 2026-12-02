import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AppNotification, Page } from "../../shared/types";
import { get, post } from "./client";

export const notifKeys = { list: ["notifications"] as const, unread: ["notifications", "unread"] as const };

export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: notifKeys.unread,
    queryFn: ({ signal }) => get<{ count: number }>("/notifications/unread-count", signal).then((r) => r.count),
    refetchInterval: 30_000,
    enabled,
  });
}

export function useNotifications() {
  return useInfiniteQuery({
    queryKey: notifKeys.list,
    queryFn: ({ pageParam, signal }) => get<Page<AppNotification>>(`/notifications${pageParam ? `?cursor=${pageParam}` : ""}`, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: 30_000,
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => post("/notifications/read", ids ? { ids } : {}),
    // la campanella si azzera subito, senza aspettare il server
    onMutate: (ids) => {
      if (!ids) qc.setQueryData(notifKeys.unread, 0);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notifKeys.list });
    },
  });
}
