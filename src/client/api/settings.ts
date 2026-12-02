import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UserSettings } from "../../shared/schemas";
import { get, put } from "./client";

const key = ["me", "settings"] as const;

export function useSettings() {
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) => get<{ settings: UserSettings }>("/me/settings", signal).then((r) => r.settings),
  });
}

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: UserSettings) => put<{ settings: UserSettings }>("/me/settings", s).then((r) => r.settings),
    onMutate: (s) => {
      const prev = qc.getQueryData<UserSettings>(key);
      qc.setQueryData(key, s);
      return { prev };
    },
    onError: (_e, _s, ctx) => ctx?.prev && qc.setQueryData(key, ctx.prev),
    onSuccess: (s) => qc.setQueryData(key, s),
  });
}
