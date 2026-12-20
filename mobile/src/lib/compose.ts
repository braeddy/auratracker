import { ApiError, UPLOAD_NETWORK_ERROR, uploadResult, uploadTarget } from "@common/http";
import { checkVideoSize, uploadMedia, type UploadedFile } from "@common/uploads";
import { useMutation } from "@tanstack/react-query";
import { File } from "expo-file-system";
import * as LegacyFS from "expo-file-system/legacy";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { PickedMedia } from "./capture";

/** Le regole di caricamento (50 MB per i video) sono comuni alla webapp (src/common/uploads.ts, dall'app 0.28.0). */
export { MAX_VIDEO_MB } from "@common/uploads";

export interface UploadedMedia extends UploadedFile {
  type: "image" | "video";
  /** Il file sul telefono, per l'anteprima (senza aspettare il server). */
  localUri: string;
  thumb?: string;
  assetId?: string;
}

/**
 * Il video come corpo grezzo, letto dal disco dal codice nativo (`createUploadTask`): `fetch(uri).blob()` lo copierebbe
 * in memoria passando dal base64, lento con 50 MB. Indirizzo, intestazioni ed errori sono quelli del client comune.
 */
async function sendVideoFile(uri: string, contentType: string, onProgress: (p: number) => void) {
  const { url, headers } = uploadTarget("/uploads");
  const task = LegacyFS.createUploadTask(
    url,
    uri,
    {
      httpMethod: "POST",
      uploadType: LegacyFS.FileSystemUploadType.BINARY_CONTENT,
      sessionType: LegacyFS.FileSystemSessionType.FOREGROUND,
      headers: { ...headers, "content-type": contentType },
    },
    (e) => e.totalBytesExpectedToSend > 0 && onProgress(e.totalBytesSent / e.totalBytesExpectedToSend),
  );
  let res;
  try {
    res = await task.uploadAsync();
  } catch {
    throw new ApiError(0, "NETWORK", UPLOAD_NETWORK_ERROR);
  }
  if (!res) throw new ApiError(0, "NETWORK", "Caricamento annullato. Riprova.");
  return uploadResult<UploadedFile>(res.status, res.body, "/uploads");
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
        checkVideoSize(asset.fileSize ?? 0);
        checkVideoSize(new File(asset.uri).size);
        const type = asset.mimeType?.startsWith("video/") ? asset.mimeType : "video/mp4";
        const r = await sendVideoFile(asset.uri, type, onProgress);
        return { key: r.key, url: r.url, type: "video", localUri: asset.uri, thumb: asset.thumb, assetId: asset.assetId };
      }
      const long = Math.max(asset.width, asset.height);
      const ctx = ImageManipulator.manipulate(asset.uri);
      if (long > 1600) ctx.resize(asset.width >= asset.height ? { width: 1600 } : { height: 1600 });
      const image = await ctx.renderAsync();
      const saved = await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
      const form = new FormData();
      // in React Native un file si aggiunge con uri, nome e tipo
      form.append("file", { uri: saved.uri, name: "foto.jpg", type: "image/jpeg" } as unknown as Blob);
      const r = await uploadMedia(form, null, onProgress);
      return { key: r.key, url: r.url, type: "image", localUri: saved.uri, thumb: asset.thumb, assetId: asset.assetId };
    },
  });
}

/** Il file sul telefono di una bozza riletta può non esserci più (cache svuotata): allora l'anteprima viene dal server. */
export function checkLocalFile(m: UploadedMedia): UploadedMedia {
  if (!m.localUri) return m;
  try {
    return new File(m.localUri).exists ? m : { ...m, localUri: "" };
  } catch {
    return { ...m, localUri: "" };
  }
}
