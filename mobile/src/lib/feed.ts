import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import type { Page, Post, UserProfile, VoteEntry } from "@shared/types";
import { del, get, post as postJson, put } from "./api";

/** Aggiornamento leggero di post e commenti aperti (FEED_POLL_MS della webapp). */
export const POLL_MS = 25_000;

/** Il feed: tutto (Home), i post su una persona (`user`) o scritti da lei (`author`). Stesse chiavi della PWA. */
export function useFeed(filter: { user?: string; author?: string } = {}) {
  const key = filter.user ? ["feed", "user", filter.user] : filter.author ? ["feed", "author", filter.author] : ["feed", "all"];
  return useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => {
      const qs = new URLSearchParams();
      if (filter.user) qs.set("user", filter.user);
      if (filter.author) qs.set("author", filter.author);
      if (pageParam) qs.set("cursor", pageParam);
      const q = qs.toString();
      return get<Page<Post>>(`/feed${q ? `?${q}` : ""}`, signal);
    },
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** Profilo di una persona: aura, numeri, storico (GET /api/users/:id/profile). */
export function useProfile(userId: string) {
  return useQuery({
    queryKey: ["profile", userId],
    queryFn: ({ signal }) => get<UserProfile>(`/users/${userId}/profile`, signal),
    enabled: !!userId,
  });
}

/** Applica una modifica a un post ovunque sia in cache: feed, profili e dettaglio (updatePostInCache della webapp). */
export function updatePostInCache(qc: QueryClient, postId: string, fn: (p: Post) => Post) {
  qc.setQueryData<Post>(["post", postId], (x) => (x ? fn(x) : x));
  qc.setQueriesData<InfiniteData<Page<Post>>>({ queryKey: ["feed"] }, (data) =>
    data ? { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.map((x) => (x.id === postId ? fn(x) : x)) })) } : data,
  );
}

/** Sostituisce un post aggiornato in tutti i feed e nel dettaglio. */
export function upsertPostInCache(qc: QueryClient, updated: Post) {
  updatePostInCache(qc, updated.id, () => updated);
}

/** Il post (GET /api/posts/:id). Parte da quello già nel feed, se c'è, così la pagina si apre subito. */
export function usePost(postId: string) {
  const qc = useQueryClient();
  return useQuery<Post>({
    queryKey: ["post", postId],
    queryFn: ({ signal }) => get<{ post: Post }>(`/posts/${postId}`, signal).then((r) => r.post),
    placeholderData: (): Post | undefined => {
      for (const [, data] of qc.getQueriesData<InfiniteData<Page<Post>>>({ queryKey: ["feed"] })) {
        const found = data?.pages.flatMap((p) => p.items).find((x) => x.id === postId);
        if (found) return found;
      }
      return undefined;
    },
    refetchInterval: POLL_MS,
  });
}

/** Chi ha dato quanta aura (GET /api/posts/:id/aura). */
export function useGivers(postId: string) {
  return useQuery({
    queryKey: ["post", postId, "votes"],
    queryFn: ({ signal }) => get<{ votes: VoteEntry[] }>(`/posts/${postId}/aura`, signal).then((r) => r.votes),
  });
}

/** Elimina il tuo post: l'aura che ha portato viene tolta, insieme a commenti e reazioni. */
export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (postId: string) => del(`/posts/${postId}`).then(() => postId),
    onSuccess: (postId) => {
      qc.removeQueries({ queryKey: ["post", postId] });
      void qc.invalidateQueries({ queryKey: ["feed"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      void qc.invalidateQueries({ queryKey: ["profile"] });
      void qc.invalidateQueries({ queryKey: ["leaderboard"] });
    },
  });
}

const seenPosts = new Set<string>();

/** Aperto il post, le sue notifiche sono lette (POST /api/notifications/read, una volta per apertura dell'app). */
export function markPostSeen(qc: QueryClient, postId: string) {
  if (seenPosts.has(postId)) return;
  seenPosts.add(postId);
  postJson("/notifications/read", { postIds: [postId] })
    .then(() => qc.invalidateQueries({ queryKey: ["notifications"] }))
    .catch(() => seenPosts.delete(postId)); // riproverà la prossima volta
}

/** Dai, cambia (value) o togli (null) la tua aura su un post: PUT o DELETE /api/posts/:id/aura, come useGiveAura della webapp. */
export function useGiveAura(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (value: string | null) =>
      (value === null ? del<{ post: Post }>(`/posts/${postId}/aura`) : put<{ post: Post }>(`/posts/${postId}/aura`, { value })).then((r) => r.post),
    onSuccess: (p) => {
      upsertPostInCache(qc, p);
      void qc.invalidateQueries({ queryKey: ["post", p.id, "votes"] });
      // cambiano l'aura delle persone del post: profili e classifica
      void qc.invalidateQueries({ queryKey: ["profile"] });
      void qc.invalidateQueries({ queryKey: ["leaderboard"] });
    },
  });
}
