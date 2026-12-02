import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { UserPublic } from "../../shared/types";
import { prepareImage } from "../lib/image";
import { meKey } from "./auth";
import { api, del } from "./client";

function form(blob: Blob) {
  const f = new FormData();
  f.append("file", blob, "foto.jpg");
  return f;
}

export function useUploadPostImage(groupId: string) {
  return useMutation({
    mutationFn: async (file: File) => {
      const blob = await prepareImage(file, { maxSide: 1600 });
      return api<{ key: string; url: string }>(`/uploads?groupId=${groupId}`, { method: "POST", body: form(blob) });
    },
  });
}

function onUserChanged(qc: ReturnType<typeof useQueryClient>, user: UserPublic) {
  qc.setQueryData(meKey, user);
  // L'avatar compare ovunque (membri, feed, classifica): ricarica il resto.
  void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== meKey[0] });
}

export function useUploadAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const blob = await prepareImage(file, { maxSide: 512, square: true });
      return api<{ user: UserPublic }>("/me/avatar", { method: "POST", body: form(blob) });
    },
    onSuccess: ({ user }) => onUserChanged(qc, user),
  });
}

export function useRemoveAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => del<{ user: UserPublic }>("/me/avatar"),
    onSuccess: ({ user }) => onUserChanged(qc, user),
  });
}
