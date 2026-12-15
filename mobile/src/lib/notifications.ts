import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { AppNotification, NotificationTodo, Page } from "@shared/types";
import { get, post } from "./api";

/** Stesse chiavi della webapp (src/client/api/notifications.ts). */
export const notifKeys = { list: ["notifications"] as const, unread: ["notifications", "unread"] as const, todo: ["notifications", "todo"] as const };

/** Il numero rosso sulla campanella. */
export function useUnreadCount() {
  return useQuery({
    queryKey: notifKeys.unread,
    queryFn: ({ signal }) => get<{ count: number }>("/notifications/unread-count?likes=1", signal).then((r) => r.count),
    refetchInterval: 60_000,
  });
}

export function useNotifications() {
  return useInfiniteQuery({
    queryKey: notifKeys.list,
    // likes=1: dalla 0.26.0 l'app sa mostrare i «mi piace» ai commenti (l'app 0.25 no, quindi il server li dà solo a chi li chiede)
    queryFn: ({ pageParam, signal }) => get<Page<AppNotification>>(`/notifications?likes=1${pageParam ? `&cursor=${pageParam}` : ""}`, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: 60_000,
  });
}

/** Quello che aspetta una tua risposta (dalla 0.26.0, come la webapp 2.30.0): «Da fare» in cima alle notifiche. */
export function useNotificationTodo() {
  return useQuery({
    queryKey: notifKeys.todo,
    queryFn: ({ signal }) => get<NotificationTodo>("/notifications/todo", signal).then((r) => r.items),
    refetchInterval: 60_000,
  });
}

/** Segna lette tutte le notifiche (senza `ids`) o solo alcune. */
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

/*
 * Post visti (come useMarkPostSeen della webapp): un post rimasto sullo schermo nel feed per 1 s, o aperto, segna
 * lette le sue notifiche. Gli id si raccolgono e partono insieme in una sola richiesta, una volta per apertura dell'app.
 */
const sentPosts = new Set<string>();
let queue: string[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

export function markPostSeen(qc: QueryClient, postId: string) {
  if (sentPosts.has(postId)) return;
  sentPosts.add(postId);
  queue.push(postId);
  clearTimeout(timer);
  timer = setTimeout(() => {
    const postIds = queue.splice(0, 100);
    queue = [];
    post("/notifications/read", { postIds })
      .then(() => qc.invalidateQueries({ queryKey: notifKeys.list }))
      .catch(() => postIds.forEach((id) => sentPosts.delete(id))); // riproverà la prossima volta che lo vedi
  }, 800);
}

/** Quanto deve restare visibile un post nel feed per contare come visto. */
export const SEEN_AFTER_MS = 1000;

/**
 * Menzioni lette (dalla 0.13.0, come useMarkMentionsSeen della webapp 2.18.0): aprendo la pagina di un post, le
 * notifiche «ti ha citato in un commento» di quel post (e, dalla 0.26.0, i «mi piace» ai tuoi commenti) diventano lette
 * (i commenti si vedono solo lì). Una volta per post.
 */
const mentionsSent = new Set<string>();
export function markMentionsSeen(qc: QueryClient, postId: string) {
  if (mentionsSent.has(postId)) return;
  mentionsSent.add(postId);
  post("/notifications/read", { mentionPostIds: [postId] })
    .then(() => {
      void qc.invalidateQueries({ queryKey: notifKeys.list });
    })
    .catch(() => mentionsSent.delete(postId));
}
