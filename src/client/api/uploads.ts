import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { UserPublic } from "../../shared/types";
import { prepareImage } from "../lib/image";
import { api, del } from "../../common/http";
import { checkVideoSize, uploadMedia, type UploadedFile } from "../../common/uploads";
import { meKey } from "./auth";

export { MAX_VIDEO_MB } from "../../common/uploads";

function form(blob: Blob) {
  const f = new FormData();
  f.append("file", blob, "foto.jpg");
  return f;
}

export interface UploadedMedia extends UploadedFile {
  type: "image" | "video";
}

/** Foto (ridimensionata nel browser) o video (inviato così com'è) per un nuovo post. */
export function useUploadPostMedia(onProgress: (p: number) => void) {
  return useMutation({
    mutationFn: async (file: File): Promise<UploadedMedia> => {
      onProgress(0);
      if (file.type.startsWith("video/")) {
        checkVideoSize(file.size);
        const r = await uploadMedia(file, file.type, onProgress);
        return { ...r, type: "video" };
      }
      const blob = await prepareImage(file, { maxSide: 1600 });
      const r = await uploadMedia(form(blob), null, onProgress);
      return { ...r, type: "image" };
    },
  });
}

function onUserChanged(qc: QueryClient, user: UserPublic) {
  qc.setQueryData(meKey, user);
  // L'avatar compare ovunque (amici, feed, classifiche): ricarica il resto.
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
