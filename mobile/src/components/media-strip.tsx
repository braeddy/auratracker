import { Image } from "expo-image";
import { router } from "expo-router";
import { useVideoPlayer, type VideoThumbnail } from "expo-video";
import { useCallback, useEffect, useState } from "react";
import { Alert, AppState, Linking, Pressable, View } from "react-native";
import type { PickedMedia } from "@/lib/capture";
import { MAX_VIDEO_MB, type UploadedMedia } from "@/lib/compose";
import { askGalleryAccess, fmtDuration, galleryAccess, galleryItemToMedia, loadGallery, type GalleryItem } from "@/lib/gallery";
import { useColors } from "@/theme/colors";
import { CameraIcon, CheckIcon, ImageIcon, VideoIcon } from "./icons";
import { Spinner, Txt } from "./ui";

/** Le foto recenti che servono: due da scegliere, una sotto «Galleria» e una di scorta se quella scelta è tra queste. */
const RECENT = 4;

type Access = "unknown" | "ask" | "denied" | "granted";

/** Le ultime foto e i video della galleria, se hai dato il permesso (anche solo per alcune foto). */
function useRecentMedia() {
  const [access, setAccess] = useState<Access>("unknown");
  const [items, setItems] = useState<GalleryItem[]>([]);

  const load = useCallback(async () => {
    const a = await galleryAccess();
    if (a !== "granted" && a !== "limited") {
      setAccess(a);
      return;
    }
    setAccess("granted");
    setItems(await loadGallery({ limit: RECENT }));
  }, []);

  useEffect(() => {
    void load().catch(() => setAccess("denied"));
    // tornando dalle Impostazioni (permesso cambiato) la fila si aggiorna
    const sub = AppState.addEventListener("change", (s) => s === "active" && void load().catch(() => {}));
    return () => sub.remove();
  }, [load]);

  const ask = useCallback(async () => {
    const a = await askGalleryAccess();
    if (a === "granted" || a === "limited") await load();
    else setAccess(a);
  }, [load]);

  return { access, items, ask };
}

/** Quello che stai allegando: in caricamento (`PickedMedia`) o già caricato (`UploadedMedia`). */
type Attached = Pick<PickedMedia, "uri" | "type" | "thumb" | "assetId">;

/**
 * Foto o video del post, dentro la scheda: una fila di quattro riquadri quadrati che riempie sempre la larghezza del
 * contenuto (niente scorrimento, niente riquadri tagliati sul bordo). Il primo apre la nostra fotocamera (`/fotocamera`),
 * poi le ultime foto o video della galleria (un tocco li sceglie), l'ultimo apre la nostra galleria (`/galleria`), con sotto
 * la miniatura successiva velata. Quello che hai scelto prende il secondo posto, accanto a «Scatta», con l'anello viola e
 * la spunta come le persone scelte in alto (niente anteprima grande: la pagina resta tutta nello schermo); toccandolo di
 * nuovo lo togli. Senza permesso le foto recenti diventano un pulsante unico.
 */
export function MediaStrip({
  pending,
  progress,
  selected,
  onPick,
  onRemove,
}: {
  /** Quello che si sta caricando, se c'è. */
  pending: PickedMedia | null;
  progress: number;
  selected: UploadedMedia | null;
  onPick: (m: PickedMedia) => void;
  onRemove: () => void;
}) {
  const c = useColors();
  const { access, items, ask } = useRecentMedia();
  const [opening, setOpening] = useState<string | null>(null);
  const pct = Math.round(progress * 100);
  const attached: Attached | null = pending ?? (selected ? { uri: selected.localUri, type: selected.type, thumb: selected.thumb, assetId: selected.assetId } : null);

  async function pickRecent(r: GalleryItem) {
    if (opening || pending) return;
    setOpening(r.asset.id);
    try {
      onPick(await galleryItemToMedia(r));
    } catch (err) {
      Alert.alert("Non è stato possibile aprirla", (err as Error).message);
    } finally {
      setOpening(null);
    }
  }

  // la nostra galleria, con accesa quella già allegata
  const openGallery = () => router.push({ pathname: "/galleria", params: attached?.assetId ? { scelta: attached.assetId } : {} });

  const tile = { flex: 1, aspectRatio: 1, borderRadius: 18, overflow: "hidden" as const };
  const press = ({ pressed }: { pressed: boolean }) => ({ transform: [{ scale: pressed ? 0.95 : 1 }] });
  // le foto recenti, senza quella già scelta (che sta accanto a «Scatta»)
  const others = items.filter((r) => r.asset.id !== attached?.assetId);
  const recentSlots = attached ? 1 : 2;
  const recent = others.slice(0, recentSlots);
  const behindAll = others[recentSlots];
  const kind = attached?.type === "video" ? "il video" : "la foto";

  return (
    <View>
      <View style={{ marginBottom: 10, paddingHorizontal: 4, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <Txt style={{ fontSize: 14, fontWeight: "600", color: c.muted }}>Foto o video</Txt>
        <Txt style={{ fontSize: 12, color: pending ? c.brandInk : c.muted, fontWeight: pending ? "600" : "400" }}>
          {pending ? `Caricamento… ${pct}%` : attached ? `${attached.type === "video" ? "Video scelto" : "Foto scelta"} · tocca per toglierl${attached.type === "video" ? "o" : "a"}` : `facoltativa · video fino a ${MAX_VIDEO_MB} MB`}
        </Txt>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {/* la nostra fotocamera */}
        <Pressable
          onPress={() => router.push("/fotocamera")}
          disabled={!!pending}
          accessibilityRole="button"
          accessibilityLabel="Scatta una foto o registra un video"
          style={(s) => [tile, press(s), { backgroundColor: c.brand, alignItems: "center", justifyContent: "center", gap: 4, opacity: pending ? 0.5 : 1 }]}
        >
          <CameraIcon size={28} color="#fff" />
          <Txt style={{ fontSize: 12, fontWeight: "700", color: "#fff" }}>Scatta</Txt>
        </Pressable>

        {/* quello che hai scelto: anello viola e spunta; un tocco lo toglie */}
        {attached ? (
          <Pressable
            onPress={onRemove}
            disabled={!!pending}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: true, busy: !!pending }}
            accessibilityLabel={`${attached.type === "video" ? "Video scelto" : "Foto scelta"}: tocca per togliere ${kind}`}
            style={(s) => [press(s), { flex: 1, aspectRatio: 1 }]}
          >
            <View style={[tile, { flex: undefined, width: "100%", backgroundColor: c.fill, boxShadow: `0 0 0 2px ${c.card}, 0 0 0 4.5px ${c.brand}` }]}>
              <AttachedThumb media={attached} />
              {pending ? (
                <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(20, 16, 40, 0.45)" }}>
                  <Spinner size={22} color="#fff" />
                  <View style={{ position: "absolute", left: 0, bottom: 0, height: 4, width: `${pct}%`, backgroundColor: c.brand }} />
                </View>
              ) : null}
            </View>
            {!pending ? (
              <View
                style={{
                  position: "absolute",
                  right: -5,
                  bottom: -5,
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: c.brand,
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: `0 0 0 2px ${c.card}`,
                }}
              >
                <CheckIcon size={15} color="#fff" strokeWidth={3} />
              </View>
            ) : null}
          </Pressable>
        ) : null}

        {access === "granted" ? (
          Array.from({ length: recentSlots }, (_, i) => {
            const r = recent[i];
            if (!r) return <View key={i} style={[tile, { backgroundColor: c.fill }]} />;
            return (
              <Pressable
                key={r.asset.id}
                onPress={() => void pickRecent(r)}
                disabled={!!pending}
                accessibilityRole="button"
                accessibilityLabel={r.video ? "Scegli questo video" : "Scegli questa foto"}
                style={(s) => [tile, press(s), { backgroundColor: c.fill, opacity: pending ? 0.5 : 1 }]}
              >
                <Image source={{ uri: r.thumb }} style={{ width: "100%", height: "100%" }} contentFit="cover" recyclingKey={r.asset.id} transition={120} />
                {r.video && r.duration ? <DurationBadge ms={r.duration} /> : null}
                {opening === r.asset.id ? (
                  <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0, 0, 0, 0.35)" }}>
                    <Spinner size={22} color="#fff" />
                  </View>
                ) : null}
              </Pressable>
            );
          })
        ) : (
          // senza permesso (o mentre si controlla): un pulsante largo quanto i riquadri delle foto recenti
          <Pressable
            disabled={access === "unknown" || !!pending}
            onPress={() => void (access === "denied" ? Linking.openSettings() : ask())}
            accessibilityRole="button"
            accessibilityLabel={access === "denied" ? "Consenti l'accesso alle foto nelle Impostazioni" : "Mostra qui le tue foto recenti"}
            style={(s) => [press(s), { flex: recentSlots, borderRadius: 18, backgroundColor: c.fill, alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 6 }]}
          >
            {access === "unknown" ? null : (
              <>
                <ImageIcon size={24} color={c.brandInk} />
                <Txt numberOfLines={2} style={{ fontSize: 12, fontWeight: "600", color: c.brandInk, textAlign: "center" }}>
                  {access === "denied" ? "Consenti le foto" : "Mostra le tue foto"}
                </Txt>
              </>
            )}
          </Pressable>
        )}

        {/* tutta la galleria, nella nostra schermata */}
        <Pressable
          onPress={openGallery}
          disabled={!!pending}
          accessibilityRole="button"
          accessibilityLabel="Apri la galleria"
          style={(s) => [tile, press(s), { backgroundColor: c.fill, opacity: pending ? 0.5 : 1 }]}
        >
          {access === "granted" && behindAll ? (
            <>
              <Image source={{ uri: behindAll.thumb }} style={{ width: "100%", height: "100%" }} contentFit="cover" recyclingKey={behindAll.asset.id} />
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(20, 16, 40, 0.55)" }} />
            </>
          ) : null}
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: 4 }}>
            <ImageIcon size={26} color={access === "granted" && behindAll ? "#fff" : c.brandInk} />
            <Txt style={{ fontSize: 12, fontWeight: "700", color: access === "granted" && behindAll ? "#fff" : c.brandInk }}>Galleria</Txt>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

function DurationBadge({ ms }: { ms: number }) {
  return (
    <View style={{ position: "absolute", left: 5, bottom: 5, borderRadius: 8, backgroundColor: "rgba(0, 0, 0, 0.55)", paddingHorizontal: 5, paddingVertical: 1 }}>
      <Txt style={{ fontSize: 11, fontWeight: "700", color: "#fff", fontVariant: ["tabular-nums"] }}>{fmtDuration(ms)}</Txt>
    </View>
  );
}

/** La miniatura di quello che hai scelto: dal rullino se c'è, la foto stessa, o un fotogramma del video. */
function AttachedThumb({ media }: { media: Attached }) {
  if (media.thumb || media.type === "image") {
    return <Image source={{ uri: media.thumb ?? media.uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" accessibilityIgnoresInvertColors />;
  }
  return <VideoFrame uri={media.uri} />;
}

/** Un fotogramma del video (per quelli girati con la nostra fotocamera, che non hanno una miniatura nel rullino). */
function VideoFrame({ uri }: { uri: string }) {
  const player = useVideoPlayer({ uri });
  const [frame, setFrame] = useState<VideoThumbnail | null>(null);
  useEffect(() => {
    let alive = true;
    player
      .generateThumbnailsAsync(0.2, { maxWidth: 300 })
      .then((t) => alive && setFrame(t[0] ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [player]);
  return (
    <View style={{ flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center" }}>
      {frame ? <Image source={frame} style={{ position: "absolute", width: "100%", height: "100%" }} contentFit="cover" /> : null}
      <VideoIcon size={22} color="#fff" />
    </View>
  );
}
