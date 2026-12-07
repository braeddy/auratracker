import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { Page, Post, UserProfile } from "@shared/types";
import { get } from "./api";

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
