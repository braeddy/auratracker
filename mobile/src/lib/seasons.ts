import type { SeasonRecap, SeasonStatus } from "@shared/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post } from "./api";

/** Stagione in corso e bilancio da aprire (GET /api/seasons/current, dall'app 0.23.0), come la webapp. */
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
