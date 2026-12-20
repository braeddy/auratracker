import { ApiError, postWithProgress } from "./http";

/** Foto e video dei post (dalla 2.32.0 le regole di caricamento comuni a webapp e app). */
export const MAX_VIDEO_MB = 50;

/** Quello che il server risponde a POST /api/uploads. */
export interface UploadedFile {
  key: string;
  url: string;
}

/** Ferma subito un video troppo grande, prima di caricarlo. */
export function checkVideoSize(bytes: number) {
  if (bytes > MAX_VIDEO_MB * 1024 * 1024) {
    throw new ApiError(400, "VALIDATION", `Il video è troppo grande (massimo ${MAX_VIDEO_MB} MB). Prova con una clip più corta.`);
  }
}

/** Una foto (in un FormData) o un video (corpo grezzo con il suo `contentType`), con l'avanzamento. */
export const uploadMedia = (body: Blob | FormData, contentType: string | null, onProgress: (p: number) => void) =>
  postWithProgress<UploadedFile>("/uploads", body, contentType, onProgress);
