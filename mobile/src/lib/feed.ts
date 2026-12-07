import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import type { Page, Post, UserProfile } from "@shared/types";
import { del, get, put } from "./api";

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

/** Sostituisce un post aggiornato in tutti i feed e nel dettaglio (come upsertPostInCache della webapp). */
export function upsertPostInCache(qc: QueryClient, updated: Post) {
  qc.setQueryData<Post>(["post", updated.id], (x) => (x ? updated : x));
  qc.setQueriesData<InfiniteData<Page<Post>>>({ queryKey: ["feed"] }, (data) =>
    data ? { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.map((x) => (x.id === updated.id ? updated : x)) })) } : data,
  );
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
