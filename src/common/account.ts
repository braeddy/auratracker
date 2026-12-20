import { useQuery } from "@tanstack/react-query";
import { get } from "./http";

/** Mentre si scrive il nuovo username (dalla 2.11.0): formato giusto e libero? */
export function useUsernameAvailable(username: string) {
  const u = username.trim();
  return useQuery({
    queryKey: ["username-available", u],
    queryFn: ({ signal }) => get<{ available: boolean; error?: string }>(`/me/username-available?u=${encodeURIComponent(u)}`, signal),
    enabled: u.length > 0,
    staleTime: 10_000,
  });
}
