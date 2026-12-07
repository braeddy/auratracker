import { Image } from "expo-image";
import { useMemo, useRef, useState } from "react";
import { Animated, Modal, PanResponder, Pressable, ScrollView, StatusBar, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CloseIcon } from "./icons";
import { authSource } from "./ui";

/** Di quanto bisogna trascinare verso il basso perché la foto si chiuda (CLOSE_DRAG della webapp). */
const CLOSE_DRAG = 90;

/**
 * Foto a tutto schermo, come MediaViewer della webapp: si chiude con la X, toccando lo sfondo o trascinandola
 * verso il basso (la foto segue il dito e lo sfondo schiarisce; sotto la soglia torna al suo posto con la molla).
 * Con due dita si ingrandisce (zoom della ScrollView di iOS); ingrandita, il trascinamento non chiude.
 */
export function MediaViewer({ url, label, onClose }: { url: string; label: string; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const drag = useRef(new Animated.Value(0)).current;
  const zoom = useRef(1);
  const [ratio, setRatio] = useState<number | null>(null);

  const pan = useMemo(
    () =>
      PanResponder.create({
        // conta solo un dito, verso il basso, più in verticale che in orizzontale, con la foto non ingrandita
        onMoveShouldSetPanResponderCapture: (e, g) =>
          e.nativeEvent.touches.length === 1 && zoom.current <= 1.01 && g.dy > 8 && Math.abs(g.dx) < g.dy,
        onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_e, g) => {
          if (g.dy > CLOSE_DRAG) onClose();
          else Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
        },
        onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start(),
      }),
    [drag, onClose],
  );

  const backdrop = drag.interpolate({ inputRange: [0, 280], outputRange: [1, 0.3], extrapolate: "clamp" });
  const scale = drag.interpolate({ inputRange: [0, 300], outputRange: [1, 0.8], extrapolate: "clamp" });
  const closeOpacity = drag.interpolate({ inputRange: [0, 200], outputRange: [1, 0], extrapolate: "clamp" });
  // la foto occupa tutto lo spazio che può tenendo le sue proporzioni
  const size = ratio ? (width / height > ratio ? { width: height * ratio, height } : { width, height: width / ratio }) : { width, height };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose} accessibilityViewIsModal>
      <StatusBar barStyle="light-content" />
      <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#000", opacity: backdrop }} />
      <View style={{ flex: 1 }} {...pan.panHandlers}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ width, height, alignItems: "center", justifyContent: "center" }}
          maximumZoomScale={4}
          minimumZoomScale={1}
          centerContent
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          onScroll={(e) => (zoom.current = e.nativeEvent.zoomScale ?? 1)}
          scrollEventThrottle={16}
        >
          {/* toccare lo sfondo chiude; toccare la foto no */}
          <Pressable onPress={onClose} accessible={false} style={{ position: "absolute", top: 0, left: 0, width, height }} />
          <Animated.View style={{ transform: [{ translateY: drag }, { scale }] }}>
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
