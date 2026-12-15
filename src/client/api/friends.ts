import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FriendsOverview, FriendStatus, FriendSuggestion, FriendUser } from "../../shared/types";
import { del, get, post } from "./client";

export const friendKeys = {
  all: ["friends"] as const,
  overview: ["friends", "overview"] as const,
  search: (q: string) => ["friends", "search", q] as const,
  suggestions: ["friends", "suggestions"] as const,
};

export function useFriends() {
  return useQuery({
    queryKey: friendKeys.overview,
    queryFn: ({ signal }) => get<FriendsOverview>("/friends", signal),
    refetchInterval: 60_000,
  });
}

/** Persone che potresti conoscere: amici di amici. */
export function useFriendSuggestions() {
  return useQuery({
    queryKey: friendKeys.suggestions,
    queryFn: ({ signal }) => get<{ suggestions: FriendSuggestion[] }>("/friends/suggestions", signal).then((r) => r.suggestions),
    staleTime: 60_000,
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
    onSuccess: () => {
      // Con un amico in più (o in meno) cambiano anche il feed e i profili visibili.
      void qc.invalidateQueries({ queryKey: friendKeys.all });
      void qc.invalidateQueries({ queryKey: ["feed"] });
      void qc.invalidateQueries({ queryKey: ["profile"] });
      // la richiesta esce da «Da fare» nelle notifiche (dalla 2.30.0)
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}
