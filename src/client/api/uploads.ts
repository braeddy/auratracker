import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { UserPublic } from "../../shared/types";
import { prepareImage } from "../lib/image";
import { meKey } from "./auth";
import { ApiError, api, del } from "./client";

function form(blob: Blob) {
  const f = new FormData();
  f.append("file", blob, "foto.jpg");
  return f;
}

export const MAX_VIDEO_MB = 50;

export interface UploadedMedia {
  key: string;
  url: string;
  type: "image" | "video";
}

/** Caricamento con avanzamento (fetch non lo fornisce, XMLHttpRequest sì). */
function sendWithProgress<T>(url: string, body: Blob | FormData, contentType: string | null, onProgress: (p: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api${url}`);
    if (contentType) xhr.setRequestHeader("content-type", contentType);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () => reject(new ApiError(0, "NETWORK", "Connessione persa durante il caricamento. Riprova."));
    xhr.onload = () => {
      let data: { error?: { code: string; message: string } } | null = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // risposta non JSON
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as T);
      else reject(new ApiError(xhr.status, data?.error?.code ?? "HTTP", data?.error?.message ?? "Caricamento non riuscito. Riprova."));
    };
    xhr.send(body);
  });
}

/** Foto (ridimensionata nel browser) o video (inviato così com'è) per un nuovo post. */
export function useUploadPostMedia(groupId: string, onProgress: (p: number) => void) {
  return useMutation({
    mutationFn: async (file: File): Promise<UploadedMedia> => {
      onProgress(0);
      if (file.type.startsWith("video/")) {
        if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
          throw new ApiError(400, "VALIDATION", `Il video è troppo grande (massimo ${MAX_VIDEO_MB} MB). Prova con una clip più corta.`);
        }
        const r = await sendWithProgress<{ key: string; url: string }>(`/uploads?groupId=${groupId}`, file, file.type, onProgress);
        return { ...r, type: "video" };
      }
      const blob = await prepareImage(file, { maxSide: 1600 });
      const r = await sendWithProgress<{ key: string; url: string }>(`/uploads?groupId=${groupId}`, form(blob), null, onProgress);
      return { ...r, type: "image" };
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
