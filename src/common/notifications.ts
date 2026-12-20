import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { AppNotification, NotificationTodo, Page } from "../shared/types";
import { get, post } from "./http";

export const notifKeys = { list: ["notifications"] as const, unread: ["notifications", "unread"] as const, todo: ["notifications", "todo"] as const };

/** Il numero rosso sulla campanella. */
export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: notifKeys.unread,
    queryFn: ({ signal }) => get<{ count: number }>("/notifications/unread-count?likes=1", signal).then((r) => r.count),
    refetchInterval: 60_000,
    enabled,
  });
}

export function useNotifications() {
  return useInfiniteQuery({
    queryKey: notifKeys.list,
    // likes=1: questa versione sa mostrare i «mi piace» ai commenti (dalla 2.30.0)
    queryFn: ({ pageParam, signal }) => get<Page<AppNotification>>(`/notifications?likes=1${pageParam ? `&cursor=${pageParam}` : ""}`, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: 60_000,
  });
}

/** Quello che aspetta una tua risposta (dalla 2.30.0): sezione «Da fare» in cima alle notifiche. */
export function useNotificationTodo() {
  return useQuery({
    queryKey: notifKeys.todo,
    queryFn: ({ signal }) => get<NotificationTodo>("/notifications/todo", signal).then((r) => r.items),
    refetchInterval: 60_000,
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

/*
 * Post visti (dalla 2.1.0): un post rimasto sullo schermo nel feed per 1 s, o aperto, segna come lette le sue
 * notifiche, senza doverle aprire dalla campanella. Gli id si raccolgono e partono insieme in una sola richiesta,
 * una volta per visita (o apertura dell'app).
 */
const sentPosts = new Set<string>();
let queue: string[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

/** Quanto deve restare visibile un post nel feed per contare come visto. */
export const SEEN_AFTER_MS = 1000;

/**
 * Chiude le notifiche di sistema già arrivate (le push hanno come tag l'id del post, `m<id>` per le menzioni e
 * `l<id>` per i «mi piace» ai commenti). La webapp lo fa con il service worker; senza, non si chiude niente.
 */
let closeSystemNotifications: (tags: string[]) => void = () => undefined;
export function setSystemNotificationCloser(fn: (tags: string[]) => void) {
  closeSystemNotifications = fn;
}

export const wasPostSeen = (postId: string) => sentPosts.has(postId);

export function markPostSeen(qc: QueryClient, postId: string) {
  if (sentPosts.has(postId)) return;
  sentPosts.add(postId);
  queue.push(postId);
  clearTimeout(timer);
  timer = setTimeout(() => {
    const postIds = queue.splice(0, 100);
    queue = [];
    closeSystemNotifications(postIds);
    post("/notifications/read", { postIds })
      .then(() => qc.invalidateQueries({ queryKey: notifKeys.list }))
      .catch(() => postIds.forEach((id) => sentPosts.delete(id))); // riproverà la prossima volta che lo vedi
  }, 800);
}

/**
 * Menzioni lette (dalla 2.18.0): aprendo la pagina di un post, le notifiche «ti ha citato in un commento» di quel
 * post (e, dalla 2.30.0, i «mi piace» ai tuoi commenti) diventano lette (i commenti si vedono solo lì). Una volta per post.
 */
const mentionsSent = new Set<string>();
export function markMentionsSeen(qc: QueryClient, postId: string) {
  if (mentionsSent.has(postId)) return;
  mentionsSent.add(postId);
  closeSystemNotifications([`m${postId}`, `l${postId}`]);
  post("/notifications/read", { mentionPostIds: [postId] })
    .then(() => qc.invalidateQueries({ queryKey: notifKeys.list }))
    .catch(() => mentionsSent.delete(postId));
}
