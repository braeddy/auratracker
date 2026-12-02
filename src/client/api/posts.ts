import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import type { CreatePostInput } from "../../shared/schemas";
import type { Page, Post, VoteEntry } from "../../shared/types";
import { del, get, post, put } from "./client";
import { groupKeys } from "./groups";

/** Aggiornamento del feed con polling leggero (solo con la pagina visibile). */
export const FEED_POLL_MS = 25_000;

export const postKeys = {
  feed: (groupId: string, target?: string) => ["feed", groupId, target ?? "all"] as const,
  detail: (postId: string) => ["post", postId] as const,
  votes: (postId: string) => ["post", postId, "votes"] as const,
};

export function useFeed(groupId: string, target?: string) {
  return useInfiniteQuery({
    queryKey: postKeys.feed(groupId, target),
    queryFn: ({ pageParam, signal }) => {
      const qs = new URLSearchParams();
      if (pageParam) qs.set("cursor", pageParam);
      if (target) qs.set("target", target);
      return get<Page<Post>>(`/groups/${groupId}/posts?${qs}`, signal);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: target ? false : FEED_POLL_MS,
  });
}

export function usePost(postId: string) {
  return useQuery({
    queryKey: postKeys.detail(postId),
    queryFn: ({ signal }) => get<{ post: Post }>(`/posts/${postId}`, signal).then((r) => r.post),
    refetchInterval: (q) => (q.state.data?.status === "open" ? FEED_POLL_MS : false),
  });
}

export function useVotes(postId: string, enabled: boolean) {
  return useQuery({
    queryKey: postKeys.votes(postId),
    queryFn: ({ signal }) => get<{ votes: VoteEntry[] }>(`/posts/${postId}/votes`, signal).then((r) => r.votes),
    enabled,
  });
}

/** Sostituisce un post aggiornato ovunque sia in cache (feed, dettaglio). */
export function upsertPostInCache(qc: QueryClient, updated: Post) {
  qc.setQueryData(postKeys.detail(updated.id), updated);
  qc.setQueriesData<InfiniteData<Page<Post>>>({ queryKey: ["feed", updated.groupId] }, (data) =>
    data
      ? { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.map((x) => (x.id === updated.id ? updated : x)) })) }
      : data,
  );
}

export function useCreatePost(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePostInput) => post<{ post: Post }>(`/groups/${groupId}/posts`, input).then((r) => r.post),
    onSuccess: (p) => {
      qc.setQueryData(postKeys.detail(p.id), p);
      void qc.invalidateQueries({ queryKey: ["feed", groupId] });
      void qc.invalidateQueries({ queryKey: groupKeys.all });
    },
  });
}

export function useDeletePost(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (postId: string) => del(`/posts/${postId}`).then(() => postId),
    onSuccess: (postId) => {
      qc.removeQueries({ queryKey: postKeys.detail(postId) });
      // Feed, aura, classifica e profili possono cambiare tutti (se il post aveva già assegnato aura).
      void qc.invalidateQueries({ queryKey: ["feed", groupId] });
      void qc.invalidateQueries({ queryKey: groupKeys.all });
      void qc.invalidateQueries({ queryKey: ["leaderboard", groupId] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useVote(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (value: string) => put<{ post: Post }>(`/posts/${postId}/vote`, { value }).then((r) => r.post),
    onSuccess: (p) => {
      upsertPostInCache(qc, p);
      void qc.invalidateQueries({ queryKey: groupKeys.all });
      void qc.invalidateQueries({ queryKey: ["friends", "feed"] }); // la Home «Dagli amici»
      if (p.status !== "open") {
        // Votazione chiusa: aggiorna aura, classifica e profili.
        void qc.invalidateQueries({ queryKey: ["group", p.groupId] });
        void qc.invalidateQueries({ queryKey: ["leaderboard", p.groupId] });
      }
    },
  });
}
