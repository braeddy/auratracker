import { useQuery } from "@tanstack/react-query";
import type { LeaderboardEntry, UserProfile } from "../../shared/types";
import { get } from "./client";

export function useLeaderboard(groupId: string) {
  return useQuery({
    queryKey: ["leaderboard", groupId],
    queryFn: ({ signal }) => get<{ leaderboard: LeaderboardEntry[] }>(`/groups/${groupId}/leaderboard`, signal).then((r) => r.leaderboard),
    refetchInterval: 30_000,
  });
}

export function useUserProfile(userId: string) {
  return useQuery({
    queryKey: ["profile", userId],
    queryFn: ({ signal }) => get<UserProfile>(`/users/${userId}/profile`, signal),
  });
}
