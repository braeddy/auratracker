import { Image } from "expo-image";
import { useMemo, useRef, useState } from "react";
import { Animated, Modal, PanResponder, Platform, Pressable, ScrollView, StatusBar, Text, View, useWindowDimensions, type GestureResponderEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CloseIcon } from "./icons";
import { authSource } from "./ui";

/** Di quanto bisogna trascinare verso il basso perché la foto si chiuda (CLOSE_DRAG della webapp). */
const CLOSE_DRAG = 90;

/**
 * Foto a tutto schermo, come MediaViewer della webapp: si chiude con la X, toccando lo sfondo o trascinandola
 * verso il basso (la foto segue il dito e lo sfondo schiarisce; sotto la soglia torna al suo posto con la molla).
 * Con due dita si ingrandisce: su iOS con lo zoom della ScrollView, su Android (dove la ScrollView non ingrandisce,
 * dalla 0.10.0) a mano con lo stesso PanResponder: due dita ingrandiscono fino a 4×, un dito sposta la foto
 * ingrandita, lasciandola sotto 1,05× torna normale. Ingrandita, il trascinamento non chiude.
 */
const ANDROID_ZOOM = Platform.OS === "android";
const MAX_ZOOM = 4;

/** Distanza tra le prime due dita. */
function fingersDistance(e: GestureResponderEvent) {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
}
export type ViewerItem = { url: string; label: string };

/**
 * Con più foto (dalla 0.13.0, come la webapp 2.18.0) si passa dall'una all'altra trascinando di lato; in alto «2/4».
 * Ingrandita una foto, lo scorrimento di lato si ferma (si sposta la foto).
 */
export function MediaViewer({ items, index = 0, onIndexChange, onClose }: { items: ViewerItem[]; index?: number; onIndexChange?: (i: number) => void; onClose: () => void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const drag = useRef(new Animated.Value(0)).current;
  const [current, setCurrent] = useState(index);
  const [zoomed, setZoomed] = useState(false);
  const backdrop = drag.interpolate({ inputRange: [0, 280], outputRange: [1, 0.3], extrapolate: "clamp" });
  const closeOpacity = drag.interpolate({ inputRange: [0, 200], outputRange: [1, 0], extrapolate: "clamp" });
  const many = items.length > 1;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose} accessibilityViewIsModal>
      <StatusBar barStyle="light-content" />
      <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#000", opacity: backdrop }} />
      <ScrollView
        horizontal
        pagingEnabled
        scrollEnabled={many && !zoomed}
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: index * width, y: 0 }}
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / width);
          if (i !== current) {
            setCurrent(i);
            onIndexChange?.(i);
          }
        }}
        style={{ flex: 1 }}
      >
        {items.map((it) => (
          <ViewerPage key={it.url} url={it.url} label={it.label} drag={drag} onClose={onClose} onZoomChange={setZoomed} />
        ))}
      </ScrollView>
      {many ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: Math.max(12, insets.top) + 10, left: 0, right: 0, alignItems: "center", opacity: closeOpacity }}>
          <View style={{ borderRadius: 999, backgroundColor: "rgba(255, 255, 255, 0.15)", paddingHorizontal: 12, paddingVertical: 4 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: "#fff", fontVariant: ["tabular-nums"] }}>
              {current + 1}/{items.length}
            </Text>
          </View>
        </Animated.View>
      ) : null}
      <Animated.View style={{ position: "absolute", top: Math.max(12, insets.top), right: 12, opacity: closeOpacity }}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Chiudi"
          hitSlop={8}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: "rgba(255, 255, 255, 0.15)",
            alignItems: "center",
            justifyContent: "center",
            transform: [{ scale: pressed ? 0.9 : 1 }],
          })}
        >
          <CloseIcon size={20} color="#fff" />
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

/** Una foto: trascinarla in basso chiude, con due dita si ingrandisce. */
function ViewerPage({ url, label, drag, onClose, onZoomChange }: { url: string; label: string; drag: Animated.Value; onClose: () => void; onZoomChange: (z: boolean) => void }) {
  const { width, height } = useWindowDimensions();
  const zoom = useRef(1);
  const [zoomed, setZoomed] = useState(false);
  const setZoom = (z: number) => {
    const was = zoom.current > 1.01;
    zoom.current = z;
    if (was !== z > 1.01) {
      setZoomed(z > 1.01);
      onZoomChange(z > 1.01);
    }
  };
  const [ratio, setRatio] = useState<number | null>(null);
  // solo Android: ingrandimento e spostamento fatti a mano
  const pinch = useRef(new Animated.Value(1)).current;
  const offset = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const g0 = useRef({ mode: "none" as "none" | "drag" | "pinch" | "pan", dist: 0, scale: 1, x: 0, y: 0, ox: 0, oy: 0, lx: 0, ly: 0 });

  const pan = useMemo(() => {
    const isClose = (e: GestureResponderEvent, dx: number, dy: number) =>
      e.nativeEvent.touches.length === 1 && zoom.current <= 1.01 && dy > 8 && Math.abs(dx) < dy;
    const resetZoom = () => {
      setZoom(1);
      g0.current.ox = g0.current.oy = g0.current.lx = g0.current.ly = 0;
      Animated.parallel([
        Animated.spring(pinch, { toValue: 1, useNativeDriver: true }),
        Animated.spring(offset, { toValue: { x: 0, y: 0 }, useNativeDriver: true }),
      ]).start();
    };
    return PanResponder.create({
      // iOS: conta solo un dito verso il basso, con la foto non ingrandita (lo zoom lo fa la ScrollView).
      // Android: anche due dita (ingrandire) e un dito con la foto ingrandita (spostarla).
      onStartShouldSetPanResponderCapture: (e) => ANDROID_ZOOM && e.nativeEvent.touches.length === 2,
      onMoveShouldSetPanResponderCapture: (e, g) =>
        isClose(e, g.dx, g.dy) ||
        (ANDROID_ZOOM && (e.nativeEvent.touches.length === 2 || (zoom.current > 1.01 && Math.hypot(g.dx, g.dy) > 4))),
      onPanResponderGrant: (e) => {
        const s = g0.current;
        s.mode = "none";
        s.dist = 0;
        s.scale = zoom.current;
        if (e.nativeEvent.touches.length === 2) s.mode = "pinch";
      },
      onPanResponderMove: (e, g) => {
        const s = g0.current;
        if (ANDROID_ZOOM && e.nativeEvent.touches.length === 2) {
          const d = fingersDistance(e);
          if (s.mode !== "pinch" || !s.dist) {
            s.mode = "pinch";
            s.dist = d;
            s.scale = zoom.current;
            return;
          }
          const z = Math.min(MAX_ZOOM, Math.max(1, (s.scale * d) / s.dist));
          setZoom(z);
          pinch.setValue(z);
          return;
        }
        if (s.mode === "pinch") return; // un dito alzato durante il pizzico: si aspetta il rilascio
        if (ANDROID_ZOOM && zoom.current > 1.01) {
          if (s.mode !== "pan") {
            s.mode = "pan";
            s.x = g.dx;
            s.y = g.dy;
          }
          // non oltre i bordi della foto ingrandita
          const maxX = ((zoom.current - 1) * width) / 2;
          const maxY = ((zoom.current - 1) * height) / 2;
          const x = Math.max(-maxX, Math.min(maxX, s.ox + g.dx - s.x));
          const y = Math.max(-maxY, Math.min(maxY, s.oy + g.dy - s.y));
          offset.setValue({ x, y });
          s.lx = x;
          s.ly = y;
          return;
        }
        s.mode = "drag";
        drag.setValue(Math.max(0, g.dy));
      },
      onPanResponderRelease: (_e, g) => {
        const s = g0.current;
        if (s.mode === "drag") {
          if (g.dy > CLOSE_DRAG) onClose();
          else Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
        } else if (s.mode === "pan") {
          s.ox = s.lx;
          s.oy = s.ly;
        } else if (s.mode === "pinch" && zoom.current < 1.05) resetZoom();
        s.mode = "none";
      },
      onPanResponderTerminate: () => {
        Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start();
        g0.current.mode = "none";
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag, onClose, pinch, offset, width, height]);

  const scale = drag.interpolate({ inputRange: [0, 300], outputRange: [1, 0.8], extrapolate: "clamp" });
  // la foto occupa tutto lo spazio che può tenendo le sue proporzioni
  const size = ratio ? (width / height > ratio ? { width: height * ratio, height } : { width, height: width / ratio }) : { width, height };

  return (
      <View style={{ width, height }} {...pan.panHandlers}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ width, height, alignItems: "center", justifyContent: "center" }}
          maximumZoomScale={4}
          minimumZoomScale={1}
          // iOS: scorrevole solo con la foto ingrandita (per spostarla). Prima lo era sempre e rimbalzava in verticale:
          // il trascinamento verso il basso lo prendeva lei e la foto non si chiudeva (dall'app 0.24.0).
          // Il pizzico per ingrandire funziona lo stesso.
          scrollEnabled={zoomed}
          alwaysBounceVertical={false}
          alwaysBounceHorizontal={false}
          centerContent
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          onScroll={(e) => setZoom(e.nativeEvent.zoomScale ?? 1)}
          scrollEventThrottle={16}
        >
          {/* toccare lo sfondo chiude; toccare la foto no */}
          <Pressable onPress={onClose} accessible={false} style={{ position: "absolute", top: 0, left: 0, width, height }} />
          <Animated.View
            style={{
              transform: ANDROID_ZOOM
                ? [{ translateX: offset.x }, { translateY: Animated.add(drag, offset.y) }, { scale: Animated.multiply(scale, pinch) }]
                : [{ translateY: drag }, { scale }],
            }}
          >
            <Pressable onPress={() => {}} accessible={false}>
              <Image
                source={authSource(url)}
                onLoad={(e) => e.source.width && e.source.height && setRatio(e.source.width / e.source.height)}
                style={size}
                contentFit="contain"
                accessibilityLabel={label}
              />
            </Pressable>
          </Animated.View>
        </ScrollView>
      </View>
  );
}
