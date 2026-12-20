import { useQuery } from "@tanstack/react-query";
import type { LeaderboardEntry, UserProfile } from "../shared/types";
import { get } from "./http";

/** Classifica tra te e i tuoi amici (dalla 2.0.0). */
export function useLeaderboard() {
  return useQuery({
    queryKey: ["leaderboard", "friends"],
    queryFn: ({ signal }) => get<{ leaderboard: LeaderboardEntry[] }>("/leaderboard", signal).then((r) => r.leaderboard),
    refetchInterval: 60_000,
  });
}

/** Profilo di una persona (il proprio compreso). */
export function useUserProfile(userId: string) {
  return useQuery({
    queryKey: ["profile", userId],
    queryFn: ({ signal }) => get<UserProfile>(`/users/${userId}/profile`, signal),
    enabled: !!userId,
  });
}
