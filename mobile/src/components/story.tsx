import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePrefs } from "@/lib/prefs";
import { hero } from "@/theme/colors";
import { CloseIcon } from "./icons";
import { heroSurface, Txt } from "./ui";

export interface StorySlide {
  key: string;
  body: ReactNode;
}

/**
 * Schermate a tutto schermo come le storie di Instagram (dall'app 0.23.0), come Story.tsx della webapp: barre in alto,
 * tocco a destra per andare avanti, a sinistra (il primo terzo) per tornare indietro. Niente pulsanti in basso.
 * La usano il bilancio di fine stagione e il tutorial. `onEnd`, se c'è, scatta toccando avanti sull'ultima schermata.
 */
export function Story({
  slides,
  label,
  closeLabel,
  onClose,
  onEnd,
}: {
  slides: StorySlide[];
  label: string;
  closeLabel: string;
  onClose: () => void;
  onEnd?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { reduceMotion } = usePrefs();
  const [i, setI] = useState(0);
  const [width, setWidth] = useState(0);
  const at = Math.min(i, slides.length - 1);
  const slide = slides[at]!;
  const last = at === slides.length - 1;
  const rise = useRef(new Animated.Value(1)).current;

  // ogni schermata entra salendo un poco (animate-rise-in della webapp)
  useEffect(() => {
    if (reduceMotion) return;
    rise.setValue(0);
    Animated.spring(rise, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 6 }).start();
  }, [at, rise, reduceMotion]);

  const go = (d: number) => {
    if (d > 0 && last) onEnd?.();
    else setI((n) => Math.max(0, Math.min(slides.length - 1, n + d)));
  };

  return (
    <View accessibilityViewIsModal style={[heroSurface, { flex: 1, borderRadius: 0, padding: 0, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={{ flexDirection: "row", gap: 4, paddingHorizontal: 16, paddingTop: 12 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {slides.map((s, n) => (
          <View key={s.key} style={{ height: 4, flex: 1, borderRadius: 2, backgroundColor: n <= at ? "#fff" : "rgba(255, 255, 255, 0.25)" }} />
        ))}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 12 }}>
        {/* per VoiceOver/TalkBack: l'etichetta è «regolabile», scorri su o giù per cambiare schermata */}
        <Txt
          accessibilityLabel={`${label}, ${at + 1} di ${slides.length}`}
          accessibilityRole="adjustable"
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => go(e.nativeEvent.actionName === "increment" ? 1 : -1)}
          accessibilityLiveRegion="polite"
          style={{ color: hero.muted, fontSize: 14, fontWeight: "600" }}>
          {label}
        </Txt>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          hitSlop={8}
          style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: hero.tile, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.9 : 1 }] })}
        >
          <CloseIcon size={20} color="#fff" />
        </Pressable>
      </View>
      {/* tocca a destra per andare avanti, a sinistra per tornare indietro */}
      <Pressable
        style={{ flex: 1 }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onPress={(e) => go(e.nativeEvent.locationX < width / 3 ? -1 : 1)}
        accessible={false}
      >
        <ScrollView key={slide.key} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 24, paddingVertical: 24 }}>
          <Animated.View style={{ opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
            {slide.body}
          </Animated.View>
        </ScrollView>
      </Pressable>
    </View>
  );
}
