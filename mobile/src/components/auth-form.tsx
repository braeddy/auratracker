import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, type ReactNode } from "react";
import { Animated, Easing, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { usePrefs } from "@/lib/prefs";
import { useColors } from "@/theme/colors";
import { BackIcon } from "./icons";
import { RoundButton, Txt } from "./ui";

/** Il fondo sfumato in alto: viola del marchio che sfuma nel lilla e nel rosa, più cupo nel tema scuro. */
const SKY = {
  light: "linear-gradient(160deg, #8a6ff0 0%, #b9a3ff 45%, #f3b6d8 100%)",
  dark: "linear-gradient(160deg, #3a2a86 0%, #5a3fa8 50%, #8a4a86 100%)",
};

/** Cerchi concentrici sottili, come onde che partono dall'angolo in alto a destra. */
function Waves({ width, height }: { width: number; height: number }) {
  const cx = width * 0.95;
  const cy = -height * 0.1;
  const rings = Array.from({ length: 22 }, (_, i) => 30 + i * 16);
  return (
    <Svg width={width} height={height} style={{ position: "absolute", top: 0, left: 0 }} pointerEvents="none">
      {rings.map((r, i) => (
        <Circle key={r} cx={cx} cy={cy} r={r} stroke="#fff" strokeOpacity={0.32 - i * 0.011} strokeWidth={1} fill="none" />
      ))}
    </Svg>
  );
}

/**
 * Cornice di accesso e registrazione (dalla 0.16.0): in alto il fondo sfumato con le onde, l'icona e il nome;
 * sotto la scheda stondata col modulo, che sale dal basso quando si apre la pagina (salta se «Riduci animazioni»).
 * Si aprono dalla landing (`/login`), quindi in alto c'è la freccia per tornarci.
 */
export function AuthForm({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { reduceMotion } = usePrefs();
  const skyHeight = Math.max(220, Math.round(height * 0.3));

  const rise = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.spring(rise, { toValue: 1, damping: 22, stiffness: 160, mass: 1, useNativeDriver: true }).start();
  }, [rise, reduceMotion]);
  const fade = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(fade, { toValue: 1, duration: 450, delay: 120, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [fade, reduceMotion]);

  const cardY = rise.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  const headY = fade.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });

  return (
    <View style={{ flex: 1, backgroundColor: c.card }}>
      {/* il fondo sfumato sta solo in alto, così il rosa arriva fino al bordo della scheda */}
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: skyHeight + 40, experimental_backgroundImage: c.scheme === "dark" ? SKY.dark : SKY.light }} />
      <Waves width={width} height={skyHeight + 40} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <Animated.View style={{ height: skyHeight, alignItems: "center", justifyContent: "center", paddingTop: insets.top + 24, opacity: fade, transform: [{ translateY: headY }] }}>
          <Image
            source={require("../../assets/images/icon.png")}
            style={{ width: 72, height: 72, borderRadius: 20, boxShadow: "0 12px 28px -10px rgba(40, 20, 90, 0.55)" }}
            accessibilityIgnoresInvertColors
          />
          <Txt accessibilityRole="header" accessibilityLabel="AuraTracker" style={{ marginTop: 12, fontSize: 26, fontWeight: "900", letterSpacing: -1.5, color: "#fff" }}>
            auratracker.
          </Txt>
        </Animated.View>

        <Animated.View
          style={{
            flexGrow: 1,
            marginTop: -8,
            borderTopLeftRadius: 36,
            borderTopRightRadius: 36,
            backgroundColor: c.card,
            paddingHorizontal: 22,
            paddingTop: 30,
            paddingBottom: insets.bottom + 24,
            boxShadow: "0 -12px 32px -16px rgba(40, 20, 90, 0.35)",
            transform: [{ translateY: cardY }],
          }}
        >
          <Txt style={{ fontSize: 28, fontWeight: "800", textAlign: "center", letterSpacing: -0.5 }}>{title}</Txt>
          <Txt style={{ marginTop: 6, marginBottom: 24, color: c.muted, textAlign: "center" }}>{subtitle}</Txt>
          <View style={{ gap: 16 }}>{children}</View>
          <View style={{ flex: 1, minHeight: 24 }} />
          <View style={{ flexDirection: "row", justifyContent: "center", flexWrap: "wrap" }}>{footer}</View>
        </Animated.View>
      </ScrollView>
      <View style={{ position: "absolute", top: insets.top + 8, left: 16 }}>
        <RoundButton label="Indietro" onPress={() => (router.canGoBack() ? router.back() : router.replace("/login"))}>
          <BackIcon size={24} color={c.ink} />
        </RoundButton>
      </View>
    </View>
  );
}

/** «Non hai un account? Registrati»: testo grigio e link viola. */
export function AuthFooter({ text, link }: { text: string; link: ReactNode }) {
  const c = useColors();
  return (
    <Txt style={{ color: c.muted, textAlign: "center" }}>
      {text} {link}
    </Txt>
  );
}
