import { Image } from "expo-image";
import { addListener, presentPermissionsPicker } from "expo-media-library";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, FlatList, Linking, Platform, Pressable, View, useColorScheme, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CheckIcon, CloseIcon, ImageIcon } from "@/components/icons";
import { EmptyState, glassTint, RoundButton, Spinner, TopBar, Txt } from "@/components/ui";
import { deliverCapture } from "@/lib/capture";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { askGalleryAccess, fmtDuration, galleryAccess, galleryItemToMedia, loadGallery, type GalleryAccess, type GalleryFilter, type GalleryItem } from "@/lib/gallery";
import { useColors, useWall } from "@/theme/colors";

const PAGE = 60;
const COLUMNS = 3;
const GAP = 6;
const SIDE = 16;

const FILTERS: Array<[GalleryFilter, string]> = [
  ["all", "Tutto"],
  ["image", "Foto"],
  ["video", "Video"],
];

/**
 * La galleria dell'app (non quella di sistema): le foto e i video del telefono in una griglia di tre colonne come
 * `PostGrid`, dal più recente, con «Tutto / Foto / Video» in alto. Un tocco sceglie (anello viola e spunta, come le
 * persone del nuovo post), un altro toglie; «Usa la foto/il video» in fondo torna al nuovo post (`deliverCapture`).
 * `?scelta=<id>` accende quella già allegata.
 */
export default function GalleryScreen() {
  const c = useColors();
  const wall = useWall();
  const dark = useColorScheme() === "dark";
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // `?solo=foto`: la foto profilo (niente video, niente filtro)
  const { scelta, solo } = useLocalSearchParams<{ scelta?: string; solo?: string }>();
  const onlyPhotos = solo === "foto";
  const [access, setAccess] = useState<GalleryAccess>("unknown");
  const [filter, setFilter] = useState<GalleryFilter>(onlyPhotos ? "image" : "all");
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState(false);
  const [chosen, setChosen] = useState<GalleryItem | null>(null);
  const [opening, setOpening] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // la pagina che si sta caricando appartiene a questo filtro: se cambia nel frattempo, il risultato si butta
  const run = useRef(0);

  const size = Math.floor((width - SIDE * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  const reload = useCallback(async (f: GalleryFilter) => {
    const id = ++run.current;
    setLoading(true);
    try {
      const a = await galleryAccess();
      if (id !== run.current) return;
      setAccess(a);
      if (a !== "granted" && a !== "limited") {
        setItems([]);
        return;
      }
      const page = await loadGallery({ limit: PAGE, filter: f });
      if (id !== run.current) return;
      setItems(page);
      setDone(page.length < PAGE);
    } catch {
      if (id === run.current) setAccess("denied");
    } finally {
      if (id === run.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload(filter);
  }, [filter, reload]);

  // foto nuove, permessi cambiati nelle Impostazioni o nella scelta delle foto condivise
  useEffect(() => {
    const lib = addListener(() => void reload(filter));
    const app = AppState.addEventListener("change", (s) => s === "active" && void reload(filter));
    return () => {
      lib.remove();
      app.remove();
    };
  }, [filter, reload]);

  // la foto già allegata al post resta accesa, se è tra quelle caricate
  const preselected = useRef(false);
  useEffect(() => {
    if (!scelta || preselected.current) return;
    const it = items.find((i) => i.asset.id === scelta);
    if (it) {
      preselected.current = true;
      setChosen(it);
    }
  }, [items, scelta]);

  async function more() {
    if (loading || done || (access !== "granted" && access !== "limited")) return;
    const id = run.current;
    setLoading(true);
    try {
      const page = await loadGallery({ offset: items.length, limit: PAGE, filter });
      if (id !== run.current) return;
      setItems((prev) => [...prev, ...page]);
      setDone(page.length < PAGE);
    } finally {
      if (id === run.current) setLoading(false);
    }
  }

  async function ask() {
    const a = await askGalleryAccess();
    setAccess(a);
    if (a === "granted" || a === "limited") void reload(filter);
  }

  async function use() {
    if (!chosen || opening) return;
    setOpening(true);
    try {
      deliverCapture(await galleryItemToMedia(chosen));
      router.back();
    } catch {
      setOpening(false);
    }
  }

  const top = insets.top + 60;
  // tirando giù si rilegge la galleria (foto appena scattate o condivise)
  const { refreshControl, scrollProps } = usePullRefresh(() => reload(filter), top);
  const bottom = Math.max(12, insets.bottom - 8);
  const ok = access === "granted" || access === "limited";

  const header = (
    <View style={{ gap: 12, marginBottom: 12 }}>
      {/* Tutto / Foto / Video */}
      <View accessibilityRole="radiogroup" style={{ display: onlyPhotos ? "none" : "flex", flexDirection: "row", gap: 4, alignSelf: "flex-start", borderRadius: 20, backgroundColor: c.fill, padding: 3 }}>
        {FILTERS.map(([f, label]) => {
          const on = f === filter;
          return (
            <Pressable
              key={f}
              onPress={() => {
                setFilter(f);
                // una scelta che il filtro nasconde si toglie: «Usa» non deve allegare qualcosa che non vedi
                setChosen((cur) => (cur && ((f === "image" && cur.video) || (f === "video" && !cur.video)) ? null : cur));
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={{ height: 34, paddingHorizontal: 16, borderRadius: 17, justifyContent: "center", backgroundColor: on ? (dark ? "rgba(255, 255, 255, 0.16)" : c.card) : "transparent", boxShadow: on ? "0 1px 3px rgba(20, 10, 50, 0.14)" : undefined }}
            >
              <Txt style={{ fontSize: 14, fontWeight: "700", color: on ? c.ink : c.muted }}>{label}</Txt>
            </Pressable>
          );
        })}
      </View>
      {access === "limited" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, backgroundColor: c.card, paddingVertical: 10, paddingLeft: 14, paddingRight: 8 }}>
          <Txt style={{ flex: 1, fontSize: 13, color: c.muted }}>Vedi solo le foto che hai condiviso con AuraTracker.</Txt>
          <Pressable
            onPress={() => void (Platform.OS === "ios" ? presentPermissionsPicker().then(() => reload(filter)) : Linking.openSettings())}
            accessibilityRole="button"
            style={({ pressed }) => ({ borderRadius: 14, backgroundColor: c.fill, paddingHorizontal: 12, paddingVertical: 7, opacity: pressed ? 0.7 : 1 })}
          >
            <Txt style={{ fontSize: 13, fontWeight: "700", color: c.brandInk }}>Scegli altre</Txt>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[{ flex: 1 }, wall]}>
      {ok ? (
        <FlatList
          data={items}
          keyExtractor={(i) => i.asset.id}
          numColumns={COLUMNS}
          columnWrapperStyle={{ gap: GAP }}
          contentContainerStyle={{ paddingHorizontal: SIDE, paddingTop: top, paddingBottom: 96 + bottom, gap: GAP }}
          ListHeaderComponent={header}
          ListEmptyComponent={
            loading ? undefined : (
              <EmptyState emoji="🖼️" title={filter === "video" ? "Nessun video" : filter === "image" ? "Nessuna foto" : "La galleria è vuota"}>
                {access === "limited" ? "Condividi altre foto con «Scegli altre»." : "Le foto e i video del telefono compariranno qui."}
              </EmptyState>
            )
          }
          ListFooterComponent={loading ? <View style={{ paddingVertical: 24, alignItems: "center" }}><Spinner /></View> : undefined}
          refreshControl={refreshControl}
          onEndReached={() => void more()}
          onEndReachedThreshold={1.5}
          {...scrollProps((e) => setScrolled(e.nativeEvent.contentOffset.y > 4))}
          scrollEventThrottle={32}
          initialNumToRender={24}
          windowSize={7}
          renderItem={({ item }) => <Tile item={item} size={size} on={chosen?.asset.id === item.asset.id} onPress={() => setChosen((cur) => (cur?.asset.id === item.asset.id ? null : item))} />}
        />
      ) : (
        <View style={{ flex: 1, paddingTop: top, paddingHorizontal: SIDE, justifyContent: "center" }}>
          {access === "unknown" ? (
            <Spinner />
          ) : (
            <View style={{ alignItems: "center", gap: 14, paddingHorizontal: 16 }}>
              <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: c.fill, alignItems: "center", justifyContent: "center" }}>
                <ImageIcon size={34} color={c.brandInk} />
              </View>
              <Txt style={{ fontSize: 20, fontWeight: "700", textAlign: "center" }}>{access === "denied" ? "Le foto non sono permesse" : onlyPhotos ? "Le tue foto" : "Le tue foto e i tuoi video"}</Txt>
              <Txt style={{ color: c.muted, textAlign: "center" }}>
                {onlyPhotos
                  ? access === "denied"
                    ? "Per scegliere la foto profilo, permetti l'accesso alle foto nelle Impostazioni."
                    : "Per scegliere la foto profilo, AuraTracker deve poter vedere la galleria."
                  : access === "denied"
                    ? "Per allegare una foto o un video, permetti l'accesso alle foto nelle Impostazioni."
                    : "Per sceglierne uno da allegare al post, AuraTracker deve poter vedere la galleria."}
              </Txt>
              <Pressable
                onPress={() => void (access === "denied" ? Linking.openSettings() : ask())}
                accessibilityRole="button"
                style={({ pressed }) => [{ height: 52, paddingHorizontal: 28, borderRadius: 26, justifyContent: "center", transform: [{ scale: pressed ? 0.97 : 1 }] }, glassTint]}
              >
                <Txt style={{ color: "#fff", fontSize: 17, fontWeight: "600" }}>{access === "denied" ? "Apri Impostazioni" : "Mostra le mie foto"}</Txt>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {/* «Usa» in basso, come «Pubblica» nel nuovo post */}
      {ok ? (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 24, paddingBottom: bottom, experimental_backgroundImage: `linear-gradient(to top, ${c.canvas} 55%, ${c.canvas}00)` }}>
          <Pressable
            onPress={() => void use()}
            disabled={!chosen || opening}
            accessibilityRole="button"
            accessibilityState={{ disabled: !chosen || opening, busy: opening }}
            style={({ pressed }) => [
              { height: 56, borderRadius: 28, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
              glassTint,
              { opacity: chosen ? 1 : 0.45, transform: [{ scale: pressed ? 0.97 : 1 }] },
            ]}
          >
            {opening ? <Spinner size={20} color="#fff" /> : null}
            <Txt style={{ color: "#fff", fontSize: 18, fontWeight: "600" }}>{!chosen ? (onlyPhotos ? "Scegli una foto" : "Scegli una foto o un video") : chosen.video ? "Usa il video" : "Usa la foto"}</Txt>
          </Pressable>
        </View>
      ) : null}

      <TopBar
        title="Galleria"
        smallTitle
        bell={false}
        scrolled={scrolled}
        left={
          <RoundButton label="Chiudi" onPress={() => router.back()}>
            <CloseIcon size={22} color={c.ink} />
          </RoundButton>
        }
      />
    </View>
  );
}

function Tile({ item, size, on, onPress }: { item: GalleryItem; size: number; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={item.video ? "Video" : "Foto"}
      style={({ pressed }) => ({ width: size, height: size, transform: [{ scale: pressed ? 0.96 : on ? 0.94 : 1 }] })}
    >
      <View style={{ flex: 1, borderRadius: 12, overflow: "hidden", backgroundColor: c.fill, boxShadow: on ? `0 0 0 2px ${c.canvas}, 0 0 0 4.5px ${c.brand}` : undefined }}>
        <Image source={{ uri: item.thumb }} style={{ width: "100%", height: "100%" }} contentFit="cover" recyclingKey={item.asset.id} transition={100} />
        {item.video && item.duration ? (
          <View style={{ position: "absolute", left: 5, bottom: 5, borderRadius: 8, backgroundColor: "rgba(0, 0, 0, 0.55)", paddingHorizontal: 5, paddingVertical: 1 }}>
            <Txt style={{ fontSize: 11, fontWeight: "700", color: "#fff", fontVariant: ["tabular-nums"] }}>{fmtDuration(item.duration)}</Txt>
          </View>
        ) : null}
      </View>
      {on ? (
        <View style={{ position: "absolute", right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13, backgroundColor: c.brand, alignItems: "center", justifyContent: "center", boxShadow: `0 0 0 2px ${c.canvas}` }}>
          <CheckIcon size={15} color="#fff" strokeWidth={3} />
        </View>
      ) : null}
    </Pressable>
  );
}
