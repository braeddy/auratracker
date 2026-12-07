import { useQuery } from "@tanstack/react-query";
import type { LeaderboardEntry } from "@shared/types";
import { get } from "./api";

/** Classifica tra te e i tuoi amici (GET /api/leaderboard), stessa chiave e stesso aggiornamento della webapp. */
export function useLeaderboard() {
  return useQuery({
    queryKey: ["leaderboard", "friends"],
    queryFn: ({ signal }) => get<{ leaderboard: LeaderboardEntry[] }>("/leaderboard", signal).then((r) => r.leaderboard),
    refetchInterval: 30_000,
  });
}
