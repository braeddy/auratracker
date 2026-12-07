import { AssetField, MediaType, PermissionStatus, Query, getPermissionsAsync, requestPermissionsAsync, type Asset } from "expo-media-library";
import { Platform } from "react-native";
import type { PickedMedia } from "./capture";

/** Una foto o un video del rullino, pronto da mostrare in un riquadro. */
export interface GalleryItem {
  asset: Asset;
  /** Miniatura: su iPhone l'id `ph://…` (la carica expo-image dalla libreria, veloce), su Android l'uri del file. */
  thumb: string;
  video: boolean;
  /** Millisecondi (solo i video). */
  duration: number | null;
}

/** `unknown` mentre si controlla; `limited` = solo le foto che hai scelto di condividere con l'app. */
export type GalleryAccess = "unknown" | "ask" | "denied" | "limited" | "granted";

export type GalleryFilter = "all" | "image" | "video";

/** Il permesso di adesso, senza chiederlo. */
export async function galleryAccess(): Promise<GalleryAccess> {
  const p = await getPermissionsAsync();
  if (p.status !== PermissionStatus.GRANTED) return p.canAskAgain ? "ask" : "denied";
  return p.accessPrivileges === "limited" ? "limited" : "granted";
}

/** Chiede il permesso (su iOS 27 apre subito la scelta delle foto da condividere). */
export async function askGalleryAccess(): Promise<GalleryAccess> {
  const p = await requestPermissionsAsync();
  if (p.status !== PermissionStatus.GRANTED) return p.canAskAgain ? "ask" : "denied";
  return p.accessPrivileges === "limited" ? "limited" : "granted";
}

/** Foto e video dal più recente, `limit` per volta a partire da `offset`. */
export async function loadGallery({ offset = 0, limit, filter = "all" }: { offset?: number; limit: number; filter?: GalleryFilter }): Promise<GalleryItem[]> {
  const types = filter === "image" ? [MediaType.IMAGE] : filter === "video" ? [MediaType.VIDEO] : [MediaType.IMAGE, MediaType.VIDEO];
  const assets = await new Query()
    .within(AssetField.MEDIA_TYPE, types)
    .orderBy({ key: AssetField.CREATION_TIME, ascending: false })
    .offset(offset)
    .limit(limit)
    .exe();
  return Promise.all(
    assets.map(async (asset): Promise<GalleryItem> => {
      const [type, duration] = await Promise.all([asset.getMediaType(), asset.getDuration()]);
      // su iPhone l'id è già `ph://<localIdentifier>`
      const thumb = Platform.OS === "ios" ? asset.id : await asset.getUri();
      const video = type === MediaType.VIDEO;
      return { asset, thumb, video, duration: video ? duration : null };
    }),
  );
}

/** Il file vero dietro un riquadro, per caricarlo. */
export async function galleryItemToMedia(item: GalleryItem): Promise<PickedMedia> {
  const [info, uri] = await Promise.all([item.asset.getInfo(), item.asset.getUri()]);
  return {
    uri,
    type: item.video ? "video" : "image",
    width: info.width,
    height: info.height,
    mimeType: item.video ? (/\.mov$/i.test(info.filename) ? "video/quicktime" : "video/mp4") : undefined,
    thumb: item.thumb,
    assetId: item.asset.id,
  };
}

/** `getDuration()` dà i millisecondi, sia su iPhone sia su Android (la documentazione dice secondi, il codice nativo no). */
export const fmtDuration = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
