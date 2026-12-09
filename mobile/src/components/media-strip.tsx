import { Image } from "expo-image";
import { router } from "expo-router";
import { useVideoPlayer, type VideoThumbnail } from "expo-video";
import { useCallback, useEffect, useState } from "react";
import { LIMITS } from "@shared/schemas";
import { Alert, AppState, Linking, Pressable, ScrollView, View } from "react-native";
import type { PickedMedia } from "@/lib/capture";
import { MAX_VIDEO_MB, type UploadedMedia } from "@/lib/compose";
import { askGalleryAccess, fmtDuration, galleryAccess, galleryItemToMedia, loadGallery, pickFromSystem, SYSTEM_PICKER, type GalleryItem } from "@/lib/gallery";
import { useColors } from "@/theme/colors";
import { CameraIcon, CheckIcon, CloseIcon, ImageIcon, VideoIcon } from "./icons";
import { authSource, Spinner, Txt } from "./ui";

/** Le foto recenti che servono: due da scegliere e una sotto «Galleria». */
const RECENT = 3;

type Access = "unknown" | "ask" | "denied" | "granted";

/** Le ultime foto e i video della galleria, se hai dato il permesso (anche solo per alcune foto). */
function useRecentMedia() {
  const [access, setAccess] = useState<Access>("unknown");
  const [items, setItems] = useState<GalleryItem[]>([]);

  const load = useCallback(async () => {
    // su Android niente accesso al rullino: c'è solo il selettore di sistema
    if (SYSTEM_PICKER) return;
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

/** Quello che stai allegando: in coda o in caricamento (`PickedMedia`) o già caricato (`UploadedMedia`). */
type Attached = { id: string; uri: string; type: "image" | "video"; thumb?: string; assetId?: string; remote?: string; state: "done" | "uploading" | "queued" };

/**
 * Foto e video del post, dentro la scheda: una fila di quattro riquadri quadrati che riempie sempre la larghezza del
 * contenuto. Il primo apre la nostra fotocamera (`/fotocamera`), poi le ultime due foto o video della galleria (un tocco
 * li aggiunge, un altro li toglie: anello viola e spunta come le persone scelte in alto), l'ultimo apre la nostra galleria
 * (`/galleria`, dove se ne scelgono più insieme), con sotto la miniatura successiva velata. Senza permesso le foto
 * recenti diventano un pulsante unico.
 * Dalla 0.13.0 (come la webapp 2.18.0) fino a 10 per post: quelli aggiunti stanno in una fila di miniature sotto,
 * da 52 (la pagina resta in una schermata), nell'ordine del post (il primo è la copertina), con la × per toglierli;
 * si caricano uno alla volta.
 */
export function MediaStrip({
  pending,
  queued,
  progress,
  selected,
  onPick,
  onRemove,
}: {
  /** Quello che si sta caricando, se c'è. */
  pending: PickedMedia | null;
  /** Quelli che aspettano il loro turno. */
  queued: PickedMedia[];
  progress: number;
  selected: UploadedMedia[];
  onPick: (m: PickedMedia) => void;
  /** Toglie quello già caricato (per `key`) o in coda (per `uri`). */
  onRemove: (id: string) => void;
}) {
  const c = useColors();
  const { access, items, ask } = useRecentMedia();
  const [opening, setOpening] = useState<string | null>(null);
  const pct = Math.round(progress * 100);
  const attached: Attached[] = [
    ...selected.map((m): Attached => ({ id: m.key, uri: m.localUri, type: m.type, thumb: m.thumb, assetId: m.assetId, remote: m.url, state: "done" })),
    ...(pending ? [{ id: pending.uri, uri: pending.uri, type: pending.type, thumb: pending.thumb, assetId: pending.assetId, state: "uploading" as const }] : []),
    ...queued.map((m): Attached => ({ id: m.uri, uri: m.uri, type: m.type, thumb: m.thumb, assetId: m.assetId, state: "queued" })),
  ];
  const full = attached.length >= LIMITS.postMediaMax;
  const chosenIds = new Set(attached.map((a) => a.assetId).filter(Boolean));

  async function pickRecent(r: GalleryItem) {
    const already = attached.find((a) => a.assetId === r.asset.id);
    if (already) return onRemove(already.id);
    if (opening || full) return;
    setOpening(r.asset.id);
    try {
      onPick(await galleryItemToMedia(r));
    } catch (err) {
      Alert.alert("Non è stato possibile aprirla", (err as Error).message);
    } finally {
      setOpening(null);
    }
  }

  // la nostra galleria: quelle già allegate restano accese, se ne possono aggiungere fino a 10
  const openGallery = () =>
    router.push({ pathname: "/galleria", params: { scelte: [...chosenIds].join(","), max: String(LIMITS.postMediaMax - attached.length) } });

  // su Android il selettore di sistema, senza permessi (dalla 0.13.5)
  async function openSystemPicker() {
    if (opening || full) return;
    setOpening("system");
    try {
      (await pickFromSystem({ max: LIMITS.postMediaMax - attached.length })).forEach(onPick);
    } catch (err) {
      Alert.alert("Non è stato possibile aprire la galleria", (err as Error).message);
    } finally {
      setOpening(null);
    }
  }

  const tile = { flex: 1, aspectRatio: 1, borderRadius: 18, overflow: "hidden" as const };
  const press = ({ pressed }: { pressed: boolean }) => ({ transform: [{ scale: pressed ? 0.95 : 1 }] });
  const recent = items.slice(0, 2);
  const behindAll = items[2];
  const position = selected.length + 1;
  const total = attached.length;

  return (
    <View>
      <View style={{ marginBottom: 10, paddingHorizontal: 4, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <Txt style={{ fontSize: 14, fontWeight: "600", color: c.muted }}>Foto o video</Txt>
        <Txt style={{ fontSize: 12, color: pending ? c.brandInk : c.muted, fontWeight: pending ? "600" : "400" }}>
          {pending
            ? total > 1
              ? `Caricamento ${position} di ${total}… ${pct}%`
              : `Caricamento… ${pct}%`
            : total > 0
              ? full
                ? `${total} di ${LIMITS.postMediaMax} · il massimo`
                : `${total} di ${LIMITS.postMediaMax} · puoi aggiungerne altri`
              : `facoltativa · video fino a ${MAX_VIDEO_MB} MB`}
        </Txt>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {/* la nostra fotocamera */}
        <Pressable
          onPress={() => router.push("/fotocamera")}
          disabled={full}
          accessibilityRole="button"
          accessibilityLabel="Scatta una foto o registra un video"
          style={(s) => [tile, press(s), { backgroundColor: c.brand, alignItems: "center", justifyContent: "center", gap: 4, opacity: full ? 0.5 : 1 }]}
        >
          <CameraIcon size={28} color="#fff" />
          <Txt style={{ fontSize: 12, fontWeight: "700", color: "#fff" }}>Scatta</Txt>
        </Pressable>

        {SYSTEM_PICKER ? (
          <Pressable
            onPress={() => void openSystemPicker()}
            disabled={full || opening !== null}
            accessibilityRole="button"
            accessibilityLabel="Scegli foto o video dalla galleria"
            style={(s) => [press(s), { flex: 3, borderRadius: 18, backgroundColor: c.fill, alignItems: "center", justifyContent: "center", gap: 4, opacity: full ? 0.5 : 1 }]}
          >
            {opening === "system" ? <Spinner size={22} color={c.brandInk} /> : <ImageIcon size={26} color={c.brandInk} />}
            <Txt style={{ fontSize: 12, fontWeight: "700", color: c.brandInk }}>Galleria</Txt>
          </Pressable>
        ) : access === "granted" ? (
          Array.from({ length: 2 }, (_, i) => {
            const r = recent[i];
            if (!r) return <View key={i} style={[tile, { backgroundColor: c.fill }]} />;
            const on = chosenIds.has(r.asset.id);
            return (
              <Pressable
                key={r.asset.id}
                onPress={() => void pickRecent(r)}
                disabled={!on && full}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: !on && full }}
                accessibilityLabel={r.video ? "Video recente" : "Foto recente"}
                style={(s) => [press(s), { flex: 1, aspectRatio: 1, opacity: !on && full ? 0.5 : 1 }]}
              >
                <View style={[tile, { flex: undefined, width: "100%", backgroundColor: c.fill, boxShadow: on ? `0 0 0 2px ${c.card}, 0 0 0 4.5px ${c.brand}` : undefined }]}>
                  <Image source={{ uri: r.thumb }} style={{ width: "100%", height: "100%" }} contentFit="cover" recyclingKey={r.asset.id} transition={120} />
                  {r.video && r.duration ? <DurationBadge ms={r.duration} /> : null}
                  {opening === r.asset.id ? (
                    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0, 0, 0, 0.35)" }}>
                      <Spinner size={22} color="#fff" />
                    </View>
                  ) : null}
                </View>
                {on ? <CheckBadge /> : null}
              </Pressable>
            );
          })
        ) : (
          // senza permesso (o mentre si controlla): un pulsante largo quanto i riquadri delle foto recenti
          <Pressable
            disabled={access === "unknown"}
            onPress={() => void (access === "denied" ? Linking.openSettings() : ask())}
            accessibilityRole="button"
            accessibilityLabel={access === "denied" ? "Consenti l'accesso alle foto nelle Impostazioni" : "Mostra qui le tue foto recenti"}
            style={(s) => [press(s), { flex: 2, borderRadius: 18, backgroundColor: c.fill, alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 6 }]}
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

        {/* tutta la galleria, nella nostra schermata (su Android c'è già il selettore di sistema) */}
        {SYSTEM_PICKER ? null : (
        <Pressable
          onPress={openGallery}
          disabled={full}
          accessibilityRole="button"
          accessibilityLabel="Apri la galleria"
          style={(s) => [tile, press(s), { backgroundColor: c.fill, opacity: full ? 0.5 : 1 }]}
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
        )}
      </View>

      {/* quelli aggiunti, nell'ordine del post: la × li toglie */}
      {attached.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          accessibilityLabel="Foto e video del post"
          style={{ marginTop: 8, marginHorizontal: -16 }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, gap: 10 }}
        >
          {attached.map((a, i) => (
            <View key={a.id} style={{ width: 52, height: 52 }}>
              <View style={{ width: 52, height: 52, borderRadius: 12, overflow: "hidden", backgroundColor: c.fill, opacity: a.state === "queued" ? 0.5 : 1 }}>
                <AttachedThumb media={a} />
                {a.state === "uploading" ? (
                  <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(20, 16, 40, 0.45)" }}>
                    <Spinner size={18} color="#fff" />
                    <View style={{ position: "absolute", left: 0, bottom: 0, height: 4, width: `${pct}%`, backgroundColor: c.brand }} />
                  </View>
                ) : null}
              </View>
              {a.state !== "uploading" ? (
                <Pressable
                  onPress={() => onRemove(a.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Togli ${a.type === "video" ? "il video" : "la foto"} ${i + 1}`}
                  hitSlop={8}
                  style={{ position: "absolute", top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: c.ink, alignItems: "center", justifyContent: "center", boxShadow: `0 0 0 2px ${c.card}` }}
                >
                  <CloseIcon size={13} color={c.card} strokeWidth={3} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

function CheckBadge() {
  const c = useColors();
  return (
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
  const style = { width: "100%" as const, height: "100%" as const };
  if (media.thumb) return <Image source={{ uri: media.thumb }} style={style} contentFit="cover" accessibilityIgnoresInvertColors />;
  // una bozza ripresa senza più il file sul telefono: l'anteprima viene dal server
  if (!media.uri && media.remote && media.type === "image") return <Image source={authSource(media.remote)} style={style} contentFit="cover" />;
  if (media.type === "image") return <Image source={{ uri: media.uri }} style={style} contentFit="cover" accessibilityIgnoresInvertColors />;
  if (!media.uri)
    return (
      <View style={{ flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center" }}>
        <VideoIcon size={22} color="#fff" />
      </View>
    );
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
