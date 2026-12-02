import { useQuery } from "@tanstack/react-query";
import type { LeaderboardEntry, MemberProfile } from "../../shared/types";
import { get } from "./client";

export function useLeaderboard(groupId: string) {
  return useQuery({
    queryKey: ["leaderboard", groupId],
    queryFn: ({ signal }) => get<{ leaderboard: LeaderboardEntry[] }>(`/groups/${groupId}/leaderboard`, signal).then((r) => r.leaderboard),
    refetchInterval: 30_000,
  });
}

export function useMemberProfile(groupId: string, userId: string) {
  return useQuery({
    queryKey: ["leaderboard", groupId, "profile", userId],
    queryFn: ({ signal }) => get<MemberProfile>(`/groups/${groupId}/members/${userId}/profile`, signal),
  });
}
