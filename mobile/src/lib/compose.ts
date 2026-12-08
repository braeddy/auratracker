import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CreatePostInput } from "@shared/schemas";
import type { Post } from "@shared/types";
import { File } from "expo-file-system";
import * as LegacyFS from "expo-file-system/legacy";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { ApiError, get, post } from "./api";
import type { PickedMedia } from "./capture";
import { API_URL } from "./config";
import { getToken } from "./token";

/** Come la webapp (src/client/api/uploads.ts): i video passano così come sono, fino a 50 MB. */
export const MAX_VIDEO_MB = 50;

export { useFriends } from "./friends";

/** Pubblica il post (POST /api/posts), poi il feed si ricarica. */
export function useCreatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePostInput) => post<{ post: Post }>("/posts", input).then((r) => r.post),
    onSuccess: (p) => {
      qc.setQueryData(["post", p.id], p);
      void qc.invalidateQueries({ queryKey: ["feed"] });
      void qc.invalidateQueries({ queryKey: ["profile"] });
      void qc.invalidateQueries({ queryKey: ["leaderboard"] });
    },
  });
}

export interface UploadedMedia {
  key: string;
  url: string;
  type: "image" | "video";
  /** Il file sul telefono, per l'anteprima (senza aspettare il server). */
  localUri: string;
  thumb?: string;
  assetId?: string;
}

/**
 * Un POST multipart con XMLHttpRequest, che dà l'avanzamento; in più `fetch` di React Native con un file nel
 * FormData sul simulatore falliva come errore di rete. Lo usa anche la foto profilo (account.ts).
 */
export function postMultipart<T>(path: string, body: FormData, onProgress?: (p: number) => void) {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}${path}`);
    const token = getToken();
    if (token) xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("x-aura-client", "app");
    xhr.setRequestHeader("accept", "application/json");
    if (onProgress) xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () => reject(new ApiError(0, "NETWORK", "Connessione persa durante il caricamento. Riprova."));
    xhr.onload = () => {
      let data: (T & { error?: { code?: string; message?: string } }) | null = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // risposta non JSON
      }
      if (xhr.status >= 200 && xhr.status < 300 && data) resolve(data);
      else reject(new ApiError(xhr.status, data?.error?.code ?? "HTTP", data?.error?.message ?? "Caricamento non riuscito. Riprova."));
    };
    xhr.send(body);
  });
}

/** POST /api/uploads con l'avanzamento: fetch non lo dà, XMLHttpRequest sì (come la webapp). */
function sendWithProgress(body: FormData, contentType: string | null, onProgress: (p: number) => void) {
  return new Promise<{ key: string; url: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/uploads`);
    const token = getToken();
    if (token) xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("x-aura-client", "app");
    xhr.setRequestHeader("accept", "application/json");
    if (contentType) xhr.setRequestHeader("content-type", contentType);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () => reject(new ApiError(0, "NETWORK", "Connessione persa durante il caricamento. Riprova."));
    xhr.onload = () => {
      let data: { key?: string; url?: string; error?: { code: string; message: string } } | null = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // risposta non JSON
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.key && data.url) resolve({ key: data.key, url: data.url });
      else reject(new ApiError(xhr.status, data?.error?.code ?? "HTTP", data?.error?.message ?? "Caricamento non riuscito. Riprova."));
    };
    xhr.send(body);
  });
}

/**
 * Il video come corpo grezzo, letto dal disco dal codice nativo (`createUploadTask`): `fetch(uri).blob()` lo copierebbe
 * in memoria passando dal base64, lento con 50 MB. Stessa risposta di sendWithProgress.
 */
async function sendVideoFile(uri: string, contentType: string, onProgress: (p: number) => void) {
  const token = getToken();
  const task = LegacyFS.createUploadTask(
    `${API_URL}/uploads`,
    uri,
    {
      httpMethod: "POST",
      uploadType: LegacyFS.FileSystemUploadType.BINARY_CONTENT,
      sessionType: LegacyFS.FileSystemSessionType.FOREGROUND,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        "x-aura-client": "app",
        accept: "application/json",
        "content-type": contentType,
      },
    },
    (e) => e.totalBytesExpectedToSend > 0 && onProgress(e.totalBytesSent / e.totalBytesExpectedToSend),
  );
  let res;
  try {
    res = await task.uploadAsync();
  } catch {
    throw new ApiError(0, "NETWORK", "Connessione persa durante il caricamento. Riprova.");
  }
  if (!res) throw new ApiError(0, "NETWORK", "Caricamento annullato. Riprova.");
  let data: { key?: string; url?: string; error?: { code: string; message: string } } | null = null;
  try {
    data = JSON.parse(res.body);
  } catch {
    // risposta non JSON
  }
  if (res.status >= 200 && res.status < 300 && data?.key && data.url) return { key: data.key, url: data.url };
  throw new ApiError(res.status, data?.error?.code ?? "HTTP", data?.error?.message ?? "Caricamento non riuscito. Riprova.");
}

/**
 * Foto o video per un nuovo post, come useUploadPostMedia della webapp: la foto si rimpicciolisce sul telefono
 * (lato lungo 1.600, JPEG all'85%: anche le HEIC dell'iPhone) e va in multipart; il video va così com'è (corpo grezzo video/*, dal disco).
 */
export function useUploadPostMedia(onProgress: (p: number) => void) {
  return useMutation({
    mutationFn: async (asset: PickedMedia): Promise<UploadedMedia> => {
      onProgress(0);
      if (asset.type === "video") {
        if ((asset.fileSize ?? 0) > MAX_VIDEO_MB * 1024 * 1024) {
          throw new ApiError(400, "VALIDATION", `Il video è troppo grande (massimo ${MAX_VIDEO_MB} MB). Prova con una clip più corta.`);
        }
        const size = new File(asset.uri).size;
        if (size > MAX_VIDEO_MB * 1024 * 1024) {
          throw new ApiError(400, "VALIDATION", `Il video è troppo grande (massimo ${MAX_VIDEO_MB} MB). Prova con una clip più corta.`);
        }
        const type = asset.mimeType?.startsWith("video/") ? asset.mimeType : "video/mp4";
        const r = await sendVideoFile(asset.uri, type, onProgress);
        return { ...r, type: "video", localUri: asset.uri, thumb: asset.thumb, assetId: asset.assetId };
      }
      const long = Math.max(asset.width, asset.height);
      const ctx = ImageManipulator.manipulate(asset.uri);
      if (long > 1600) ctx.resize(asset.width >= asset.height ? { width: 1600 } : { height: 1600 });
      const image = await ctx.renderAsync();
      const saved = await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
      const form = new FormData();
      // in React Native un file si aggiunge con uri, nome e tipo
      form.append("file", { uri: saved.uri, name: "foto.jpg", type: "image/jpeg" } as unknown as Blob);
      const r = await sendWithProgress(form, null, onProgress);
      return { ...r, type: "image", localUri: saved.uri, thumb: asset.thumb, assetId: asset.assetId };
    },
  });
}
