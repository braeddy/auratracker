import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SeasonRecap, SeasonStatus } from "../../shared/types";
import { get, post } from "./client";

/** Stagione in corso e bilancio da aprire (dalla 2.27.0). */
export function useSeasonStatus() {
  return useQuery({
    queryKey: ["season", "current"],
    queryFn: ({ signal }) => get<SeasonStatus>("/seasons/current", signal),
    staleTime: 5 * 60_000,
    refetchInterval: 15 * 60_000,
  });
}

export function useSeasonRecap(seasonId: string) {
  return useQuery({
    queryKey: ["season", "recap", seasonId],
    queryFn: ({ signal }) => get<SeasonRecap>(`/seasons/${seasonId}/recap`, signal),
    staleTime: Infinity,
  });
}

/** Il bilancio è stato aperto: sparisce il banner nella Home. */
export function useMarkRecapSeen() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (seasonId: number) => post(`/seasons/${seasonId}/recap/seen`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["season", "current"] }),
  });
}
