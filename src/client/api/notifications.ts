import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, type RefObject } from "react";
import type { AppNotification, NotificationTodo, Page } from "../../shared/types";
import { get, post } from "./client";

export const notifKeys = { list: ["notifications"] as const, unread: ["notifications", "unread"] as const, todo: ["notifications", "todo"] as const };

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
 * Post visti (dalla 2.1.0): un post rimasto sullo schermo nel feed, o aperto, segna come lette le sue notifiche,
 * senza doverle aprire dalla campanella. Gli id si raccolgono e partono insieme in una sola richiesta.
 */
const sentPosts = new Set<string>(); // già mandati in questa visita
let queue: string[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

/** Chiude anche le notifiche di sistema di quel post (le push hanno come tag l'id del post). */
function closeSystemNotifications(postIds: string[]) {
  if (!("serviceWorker" in navigator)) return;
  void navigator.serviceWorker.getRegistration().then(async (reg) => {
    if (!reg?.getNotifications) return;
    for (const id of postIds) for (const n of await reg.getNotifications({ tag: id })) n.close();
  }).catch(() => undefined);
}

export function useMarkPostSeen() {
  const qc = useQueryClient();
  return useCallback(
    (postId: string) => {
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
    },
    [qc],
  );
}

/**
 * Menzioni lette (dalla 2.18.0): aprendo la pagina di un post, le notifiche «ti ha citato in un commento» di quel
 * post (e, dalla 2.30.0, i «mi piace» ai tuoi commenti) diventano lette (i commenti si vedono solo lì). Una volta per post e per visita.
 */
const mentionsSent = new Set<string>();
export function useMarkMentionsSeen(postId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!postId || mentionsSent.has(postId)) return;
    mentionsSent.add(postId);
    closeSystemNotifications([`m${postId}`, `l${postId}`]);
    post("/notifications/read", { mentionPostIds: [postId] })
      .then(() => qc.invalidateQueries({ queryKey: notifKeys.list }))
      .catch(() => mentionsSent.delete(postId));
  }, [postId, qc]);
}

/** Quanto deve restare visibile un post nel feed per contare come visto. */
const SEEN_AFTER_MS = 1000;

/** Segna visto il post quando almeno metà della scheda (o metà dello schermo, se è più alta) resta visibile per 1 s. */
export function usePostSeenOnScreen(ref: RefObject<HTMLElement | null>, postId: string) {
  const markSeen = useMarkPostSeen();
  useEffect(() => {
    const el = ref.current;
    if (!el || sentPosts.has(postId) || typeof IntersectionObserver === "undefined") return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const needed = Math.min(entry.boundingClientRect.height, window.innerHeight) * 0.5;
        const visible = entry.isIntersecting && entry.intersectionRect.height >= needed;
        if (visible && !wait && document.visibilityState === "visible") {
          wait = setTimeout(() => {
            markSeen(postId);
            io.disconnect();
          }, SEEN_AFTER_MS);
        } else if (!visible && wait) {
          clearTimeout(wait);
          wait = undefined;
        }
      },
      { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
    );
    io.observe(el);
    return () => {
      clearTimeout(wait);
      io.disconnect();
    };
  }, [ref, postId, markSeen]);
}
