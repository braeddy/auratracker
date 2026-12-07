import { useEffect, useRef, useState } from "react";
import { Animated, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glass, Txt } from "./ui";

type ToastInput = { message: string; duration?: number };
type Listener = (t: ToastInput & { id: number }) => void;

let listener: Listener | null = null;

/** Mostra l'avviso in basso (come `useToast` della webapp). Un avviso nuovo prende il posto di quello di prima. */
export function showToast(t: ToastInput) {
  listener?.({ ...t, id: Date.now() });
}

/**
 * L'avviso di vetro sopra la capsula in basso (ToastProvider della webapp: `glass-strong`, a pillola), montato una
 * volta nel layout delle schede. Entra con un piccolo salto e sparisce da solo dopo 3,5 s.
 */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<(ToastInput & { id: number }) | null>(null);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    listener = (t) => setToast(t);
    return () => {
      listener = null;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    anim.setValue(0);
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 8 }).start();
    const timer = setTimeout(() => {
      Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => setToast((cur) => (cur?.id === toast.id ? null : cur)));
    }, toast.duration ?? 3500);
    return () => clearTimeout(timer);
  }, [toast, anim]);

  if (!toast) return null;
  // sopra la capsula: 64 di capsula, il suo margine dal fondo e 12 di spazio
  const bottom = 64 + Math.max(12, insets.bottom - 8) + 12;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 16, right: 16, bottom, alignItems: "center", zIndex: 40 }}>
      <Animated.View
        style={{
          width: "100%",
          maxWidth: 448,
          opacity: anim,
          transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }, { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        }}
      >
        <Glass strong radius={28} style={{ minHeight: 56, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 12 }}>
          <Txt accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ fontSize: 16 }}>
            {toast.message}
          </Txt>
        </Glass>
      </Animated.View>
    </View>
  );
}
