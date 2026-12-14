import type { BottomTabBarProps } from "expo-router/js-tabs";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { emitTabRefresh } from "@/lib/home-refresh";
import { usePrefs } from "@/lib/prefs";
import { font, useColors } from "@/theme/colors";
import { HomeIcon, PlusIcon, TrophyIcon, UserIcon, UsersIcon } from "./icons";
import { Glass, glassTint } from "./ui";

/** Le quattro voci della webapp, in quest'ordine; il «+» è il cerchio staccato a destra. */
const ITEMS = [
  { name: "(home)", label: "Home", Icon: HomeIcon },
  { name: "amici", label: "Amici", Icon: UsersIcon },
  { name: "classifica", label: "Classifica", Icon: TrophyIcon },
  { name: "profilo", label: "Profilo", Icon: UserIcon },
] as const;

/** Opaco al 92% per il velo sotto la barra. */
function fade(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Barra in basso della webapp (TabBar in Layout.tsx): capsula di vetro alta 64 con la pillola che scivola
 * sotto la voce attiva, e il cerchio viola «+» per il nuovo post. Sotto, un velo dello sfondo.
 */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(12, insets.bottom - 8);
  const current = state.routes[state.index]?.name;
  const active = ITEMS.findIndex((i) => i.name === current);
  const [width, setWidth] = useState(0);
  const slide = useRef(new Animated.Value(Math.max(active, 0))).current;

  const { reduceMotion } = usePrefs();
  useEffect(() => {
    if (active < 0) return;
    // «Riduci animazioni»: la pillola salta senza scivolare
    if (reduceMotion) slide.setValue(active);
    else Animated.spring(slide, { toValue: active, useNativeDriver: true, damping: 18, stiffness: 180, mass: 0.9 }).start();
  }, [active, slide, reduceMotion]);

  function go(name: string) {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const focused = current === name;
    const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    // Toccando la scheda in cui sei già si torna in cima (useScrollToTop) e la pagina si aggiorna:
    // prima solo la Home, dalla 0.23.0 anche Amici, Classifica e Profilo.
    if (focused) emitTabRefresh(name);
    if (!focused && !event.defaultPrevented) navigateToTab(route.key);
  }

  const slot = (width - 8) / ITEMS.length;
  return (
    <>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 64 + bottom + 16,
          experimental_backgroundImage: `linear-gradient(to top, ${fade(c.canvas, 0.92)} 25%, ${fade(c.canvas, 0)})`,
        }}
      />
      <View accessibilityRole="tablist" style={{ position: "absolute", left: 12, right: 12, bottom, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Glass strong radius={32} style={{ flex: 1, height: 64, paddingHorizontal: 4 }}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width + 8)}>
            {active >= 0 && width > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: 4,
                  left: 0,
                  width: slot,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: c.scheme === "dark" ? "rgba(238, 236, 243, 0.08)" : "rgba(29, 24, 45, 0.08)",
                  boxShadow: `inset 0 1px 0 ${c.glassEdge}`,
                  transform: [{ translateX: Animated.multiply(slide, slot) }],
                }}
              />
            ) : null}
            {ITEMS.map(({ name, label, Icon }, i) => {
              const on = i === active;
              const color = on ? c.brandInk : c.scheme === "dark" ? "rgba(238, 236, 243, 0.75)" : "rgba(29, 24, 45, 0.75)";
              return (
                <Pressable
                  key={name}
                  onPress={() => go(name)}
                  accessibilityRole="tab"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: on }}
                  style={{ flex: 1, height: 56, alignItems: "center", justifyContent: "center", gap: 2 }}
                >
                  <Icon size={24} color={color} strokeWidth={on ? 2.4 : 1.9} />
                  <Text style={[font, { color, fontSize: 11, fontWeight: "600", letterSpacing: -0.11 }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </Glass>
        <Pressable
          onPress={() => router.push("/nuovo")}
          accessibilityRole="button"
          accessibilityLabel="Nuovo post"
          style={({ pressed }) => [{ width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.9 : 1 }] }, glassTint]}
        >
          <PlusIcon size={28} color="#fff" strokeWidth={2.6} />
        </Pressable>
      </View>
    </>
  );
}
