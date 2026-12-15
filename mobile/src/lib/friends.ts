import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FriendsOverview, FriendStatus, FriendSuggestion, FriendUser } from "@shared/types";
import { File, Paths } from "expo-file-system";
import { del, get, post } from "./api";

/** Le stesse chiavi della webapp (src/client/api/friends.ts): i suggerimenti stanno sotto `all`, così si aggiornano con il resto. */
export const friendKeys = {
  all: ["friends"] as const,
  overview: ["friends", "overview"] as const,
  search: (q: string) => ["friends", "search", q] as const,
  suggestions: ["friends", "suggestions"] as const,
};

/** Amici, richieste ricevute e inviate (GET /api/friends). */
export function useFriends() {
  return useQuery({
    queryKey: friendKeys.overview,
    queryFn: ({ signal }) => get<FriendsOverview>("/friends", signal),
    refetchInterval: 60_000,
  });
}

/** Persone che potresti conoscere: amici di amici (GET /api/friends/suggestions). */
export function useFriendSuggestions() {
  return useQuery({
    queryKey: friendKeys.suggestions,
    queryFn: ({ signal }) => get<{ suggestions: FriendSuggestion[] }>("/friends/suggestions", signal).then((r) => r.suggestions),
    staleTime: 60_000,
  });
}

/** Ricerca per nome o @username, da 2 lettere in su (GET /api/users/search). */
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
      // Con un amico in più (o in meno) cambiano anche il feed, i profili e la classifica.
      void qc.invalidateQueries({ queryKey: friendKeys.all });
      void qc.invalidateQueries({ queryKey: ["feed"] });
      void qc.invalidateQueries({ queryKey: ["profile"] });
      void qc.invalidateQueries({ queryKey: ["leaderboard"] });
      // la richiesta esce da «Da fare» nelle notifiche (dalla 0.26.0)
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

/**
 * Suggerimenti nascosti con la ×: solo su questo telefono, al massimo 200 id (come `aura:suggerimenti-nascosti`
 * della webapp), in un file dell'app.
 */
const hiddenFile = () => new File(Paths.document, "suggerimenti-nascosti.json");

export function readHiddenSuggestions(): string[] {
  try {
    const f = hiddenFile();
    if (!f.exists) return [];
    const v: unknown = JSON.parse(f.textSync());
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function saveHiddenSuggestions(ids: string[]) {
  try {
    const f = hiddenFile();
    if (!f.exists) f.create();
    f.write(JSON.stringify(ids.slice(-200)));
  } catch {
    // pazienza: resta nascosto finché l'app è aperta
  }
}
