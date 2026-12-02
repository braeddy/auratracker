import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FriendsOverview, FriendStatus, FriendUser, Page, Post } from "../../shared/types";
import { del, get, post } from "./client";

export const friendKeys = {
  all: ["friends"] as const,
  overview: ["friends", "overview"] as const,
  search: (q: string) => ["friends", "search", q] as const,
  feed: ["friends", "feed"] as const,
};

export function useFriends() {
  return useQuery({
    queryKey: friendKeys.overview,
    queryFn: ({ signal }) => get<FriendsOverview>("/friends", signal),
    refetchInterval: 60_000,
  });
}

export function useUserSearch(q: string) {
  const term = q.trim();
  return useQuery({
    queryKey: friendKeys.search(term),
    queryFn: ({ signal }) => get<{ users: FriendUser[] }>(`/users/search?q=${encodeURIComponent(term)}`, signal).then((r) => r.users),
    enabled: term.replace(/^@/, "").length >= 2,
    staleTime: 10_000,
  });
}

/** Aggiungi / accetta (add) oppure annulla / rifiuta / rimuovi (remove). */
export function useFriendAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, action }: { userId: string; action: "add" | "remove" }) =>
      (action === "add" ? post<{ status: FriendStatus }>(`/friends/${userId}`) : del<{ status: FriendStatus }>(`/friends/${userId}`)).then((r) => r.status),
    onSuccess: () => void qc.invalidateQueries({ queryKey: friendKeys.all }),
  });
}

export type FriendFeedPage = Page<Post> & { groups: Record<string, { name: string; emoji: string }> };

/** Post che riguardano i tuoi amici, da tutti i gruppi. */
export function useFriendFeed() {
  return useInfiniteQuery({
    queryKey: friendKeys.feed,
    queryFn: ({ pageParam, signal }) => get<FriendFeedPage>(`/feed${pageParam ? `?cursor=${pageParam}` : ""}`, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: 60_000,
  });
}
