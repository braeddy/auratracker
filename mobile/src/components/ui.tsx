import { BlurView } from "expo-blur";
import { Image } from "expo-image";
import { tierInfo, type SeasonTier } from "@shared/seasons";
import type { UserPublic } from "@shared/types";
import { useEffect, useRef, type ReactNode, type Ref } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type TextInputInstance,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fileUrl } from "@/lib/config";
import { getToken } from "@/lib/token";
import { font, hero, useColors } from "@/theme/colors";
import { router } from "expo-router";
import { BackIcon, BellIcon, LoaderIcon } from "./icons";
import { useUnreadCount } from "@common/notifications";
import { usePrefs } from "@/lib/prefs";

/**
 * Componenti di base, copiati dalla webapp (src/client/components/ui.tsx e STILE-AURA.md):
 * stesse misure (1rem = 16), stessi colori, stesso carattere arrotondato.
 */

/** Sorgente di un file dell'API: serve il token anche per le immagini (/api/files controlla chi guarda). */
export function authSource(path: string) {
  const token = getToken();
  return { uri: fileUrl(path), headers: token ? { authorization: `Bearer ${token}` } : undefined, cacheKey: path };
}

/** Testo con il carattere e il colore dell'app (text-ink). */
export function Txt({ style, ...props }: TextProps) {
  const c = useColors();
  const scale = usePrefs().textSize / 100;
  return <Text {...props} style={scaleText([font, { color: c.ink, fontSize: 16 }, style], scale)} />;
}

/** «Grandezza del testo» delle impostazioni: ingrandisce carattere e interlinea (come la `font-size` di `<html>` nella webapp). */
export function scaleText(style: StyleProp<TextStyle>, scale: number): StyleProp<TextStyle> {
  if (scale === 1) return style;
  const s = StyleSheet.flatten(style) ?? {};
  return { ...s, fontSize: (s.fontSize ?? 16) * scale, lineHeight: s.lineHeight ? s.lineHeight * scale : undefined };
}

/** Il nome scritto: tutto minuscolo, peso massimo, stretto, con il punto del colore primario. */
export function Wordmark({ size = 26 }: { size?: number }) {
  const c = useColors();
  return (
    <Txt accessibilityRole="header" accessibilityLabel="AuraTracker" style={{ fontSize: size, lineHeight: size * 1.05, fontWeight: "900", letterSpacing: -0.06 * size }}>
      auratracker<Text style={{ color: c.brandInk }}>.</Text>
    </Txt>
  );
}

// Persone: 6 colori a rotazione, sempre insieme all'iniziale e al nome (Avatar.tsx della webapp).
const AVATAR_COLORS = ["#6250d6", "#2a78d6", "#0f8a6a", "#c2410c", "#b0367a", "#55606e"];
export function colorFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length]!;
}

export const initialsOf = (displayName: string) =>
  displayName
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

/**
 * Foto profilo o iniziali. `frame` (dall'app 0.23.0) è la fascia dell'ultima stagione: un bordo del suo colore,
 * come la cornice della webapp.
 */
export function Avatar({
  user,
  size = 40,
  style,
  frame,
}: {
  user: Pick<UserPublic, "id" | "displayName" | "avatarUrl">;
  size?: number;
  style?: StyleProp<ViewStyle>;
  frame?: SeasonTier | null;
}) {
  const initials = initialsOf(user.displayName);
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: colorFor(user.id), alignItems: "center", justifyContent: "center" },
        style,
        frame ? { borderWidth: Math.max(2, Math.round(size * 0.055)), borderColor: tierInfo(frame).color } : null,
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {user.avatarUrl ? (
        <Image source={authSource(user.avatarUrl)} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} />
      ) : (
        <Text style={[font, { color: "#fff", fontWeight: "700", fontSize: size * 0.4 }]}>{initials}</Text>
      )}
    </View>
  );
}

/** Vetro (.glass / .glass-strong): sfocatura dietro, velo chiaro, filo di luce in alto e ombra morbida. */
export function Glass({ strong = false, radius, style, children }: { strong?: boolean; radius: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const c = useColors();
  // «Effetto vetro» spento nelle impostazioni: fondo pieno, niente sfocatura
  if (!usePrefs().glass) {
    return <View style={[{ borderRadius: radius, boxShadow: `${c.glassShadow}, 0 0 0 0.5px ${c.glassLine}`, backgroundColor: c.card }, style]}>{children}</View>;
  }
  return (
    <View style={[{ borderRadius: radius, boxShadow: c.glassShadow }, style]}>
      <BlurView intensity={40} tint={c.scheme} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius, overflow: "hidden" }} />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderRadius: radius,
          backgroundColor: strong ? c.glassBgStrong : c.glassBg,
          boxShadow: `inset 0 1px 0 ${c.glassEdge}, 0 0 0 0.5px ${c.glassLine}`,
        }}
      />
      {children}
    </View>
  );
}

/** Vetro colorato del primario (.glass-tint): solo per l'azione principale della schermata. */
export const glassTint: ViewStyle = {
  experimental_backgroundImage: "linear-gradient(180deg, #8068de 0%, #6b4fd8 50%, #5640b6 100%)",
  boxShadow:
    "inset 0 1px 0 rgba(255, 255, 255, 0.42), inset 0 -1px 0 rgba(0, 0, 0, 0.14), 0 10px 22px -10px rgba(86, 64, 182, 0.7), 0 2px 6px -2px rgba(86, 64, 182, 0.35)",
};

/** Rotellina: l'icona della webapp che gira. */
export function Spinner({ size = 24, color }: { size?: number; color?: string }) {
  const c = useColors();
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <Animated.View accessibilityRole="progressbar" accessibilityLabel="Caricamento" style={{ width: size, height: size, transform: [{ rotate }] }}>
      <LoaderIcon size={size} color={color ?? c.brandInk} />
    </Animated.View>
  );
}

type Variant = "primary" | "secondary" | "dark" | "danger";

/** Pulsante a pillola (Button della webapp): primary = vetro viola, secondary = grigio, dark = scuro, danger = rosso tenue. */
export function Button({
  title,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const inactive = loading || disabled;
  const look: ViewStyle = variant === "primary" ? glassTint : { backgroundColor: variant === "dark" ? c.ink : variant === "danger" ? c.badSoft : c.inkSoft };
  const color = variant === "primary" ? "#fff" : variant === "dark" ? c.canvas : variant === "danger" ? c.badInk : c.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        {
          minHeight: 52,
          borderRadius: 999,
          paddingHorizontal: 24,
          paddingVertical: 8,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          opacity: disabled ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        look,
        style,
      ]}
    >
      {loading ? <Spinner size={20} color={color} /> : icon}
      <Text style={[font, { color, fontSize: 18, fontWeight: "600" }]}>{title}</Text>
    </Pressable>
  );
}

/** Campo con etichetta sopra ed errore o suggerimento sotto, come Field della webapp. */
export function Field({ label, error, hint, ...props }: TextInputProps & { label: string; error?: string; hint?: string; ref?: Ref<TextInputInstance> }) {
  const c = useColors();
  return (
    <View>
      <Txt style={{ fontWeight: "600", marginBottom: 6 }}>{label}</Txt>
      <TextInput
        placeholderTextColor={c.muted}
        selectionColor={c.brand}
        style={[
          font,
          {
            height: 48,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: error ? c.bad : c.line,
            backgroundColor: c.field,
            paddingHorizontal: 16,
            fontSize: 16,
            color: c.ink,
          },
          // su più righe (la descrizione del profilo, dall'app 0.27.0): cresce col testo
          props.multiline ? { height: undefined, minHeight: 96, paddingTop: 12, paddingBottom: 12, lineHeight: 22, textAlignVertical: "top" } : null,
        ]}
        accessibilityLabel={label}
        {...props}
      />
      {error || hint ? <Txt style={{ marginTop: 6, fontSize: 14, fontWeight: error ? "600" : "400", color: error ? c.badInk : c.muted }}>{error ?? hint}</Txt> : null}
    </View>
  );
}

/** Errore in un riquadro rosso tenue, con «Riprova» se serve. */
export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const c = useColors();
  return (
    <View accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 16, backgroundColor: c.badSoft, padding: 12 }}>
      <Txt style={{ flex: 1, color: c.badInk }}>{message}</Txt>
      {onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12, marginVertical: -12 }}>
          <Txt style={{ color: c.badInk, fontWeight: "700" }}>Riprova</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Stato vuoto: emoji in un quadrato viola tenue, titolo e testo. */
export function EmptyState({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ alignItems: "center", paddingHorizontal: 24, paddingVertical: 40 }}>
      <View style={{ width: 56, height: 56, borderRadius: 24, backgroundColor: c.brandSoft, alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
        <Text style={{ fontSize: 28 }}>{emoji}</Text>
      </View>
      <Txt accessibilityRole="header" style={{ fontSize: 18, fontWeight: "700", textAlign: "center" }}>
        {title}
      </Txt>
      {children ? <Txt style={{ marginTop: 4, maxWidth: 384, color: c.muted, textAlign: "center" }}>{children}</Txt> : null}
    </View>
  );
}

/** Pulsante tondo di vetro (barra in alto). */
export function RoundButton({ label, onPress, children }: { label: string; onPress?: () => void; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.9 : 1 }] })}>
      <Glass radius={22} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        {children}
      </Glass>
    </Pressable>
  );
}

/** Campanella con il numero rosso delle notifiche non lette: apre la pagina Notifiche. */
export function NotificationBell() {
  const c = useColors();
  const unread = useUnreadCount().data;
  return (
    <View accessibilityLabel={unread ? `Notifiche, ${unread} non lette` : "Notifiche"}>
      <RoundButton label="Notifiche" onPress={() => router.push("/notifiche")}>
        <BellIcon size={20} color={c.ink} />
      </RoundButton>
      {unread ? (
        <View
          pointerEvents="none"
          style={{ position: "absolute", top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: c.bad, borderWidth: 2, borderColor: c.canvas, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={[font, { color: "#fff", fontSize: 11, fontWeight: "700" }]}>{unread > 99 ? "99+" : unread}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Barra in alto (TopBar della webapp), fissa sopra il contenuto: senza fondo da ferma, con la tinta dello
 * sfondo quando si scorre (`scrolled`). A sinistra `left` o il titolo grande nella barra (Amici, Classifica),
 * al centro il titolo piccolo, a destra `right` e la campanella.
 */
export function TopBar({
  title,
  left,
  right,
  titleInBar = false,
  smallTitle = false,
  back = false,
  bell = true,
  scrolled,
}: {
  title: string;
  left?: ReactNode;
  right?: ReactNode;
  titleInBar?: boolean;
  smallTitle?: boolean;
  /** Freccia «Indietro» a sinistra (pagine aperte da un'altra, come il post). */
  back?: boolean;
  bell?: boolean;
  scrolled: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 20, paddingTop: insets.top }}>
      {scrolled ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: -24,
          }}
        >
          <View style={{ flex: 1, backgroundColor: c.canvas }} />
          <View style={{ height: 24, experimental_backgroundImage: `linear-gradient(to bottom, ${c.canvas}, ${c.canvas}00)` }} />
        </View>
      ) : null}
      <View style={{ minHeight: 60, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: titleInBar && back ? 0 : 4 }}>
          {back ? (
            <RoundButton label="Indietro" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}>
              <BackIcon size={24} color={c.ink} />
            </RoundButton>
          ) : null}
          {/* titolo nella barra, anche accanto alla freccia (dalla 0.26.0): allineato in tutte le pagine */}
          {titleInBar ? (
            <Txt accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1, fontSize: 32, lineHeight: 40, fontWeight: "800", letterSpacing: -0.8 }}>
              {title}
            </Txt>
          ) : back ? null : (
            left
          )}
        </View>
        {smallTitle ? (
          <Txt accessibilityRole="header" numberOfLines={1} style={{ fontSize: 17, fontWeight: "600", position: "absolute", left: 0, right: 0, bottom: 18, textAlign: "center" }} pointerEvents="none">
            {title}
          </Txt>
        ) : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {right}
          {bell ? <NotificationBell /> : null}
        </View>
      </View>
    </View>
  );
}

/** Il riquadro scuro con la luce dentro (.hero-surface): uno solo per pagina, in cima. */
export const heroSurface: ViewStyle = {
  borderRadius: 32,
  padding: 20,
  paddingTop: 24,
  experimental_backgroundImage: [
    `radial-gradient(110% 85% at 100% 0%, ${hero.glowA}, transparent 58%)`,
    `radial-gradient(90% 75% at 0% 100%, ${hero.glowB}, transparent 62%)`,
    `linear-gradient(160deg, ${hero.from}, ${hero.to})`,
  ].join(", "),
  boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 0 0 1px rgba(255, 255, 255, 0.06), 0 3px 8px -4px rgba(20, 10, 50, 0.35)",
};

/** Sezione con il titolo piccolo in grassetto sopra (Section della webapp). */
export function Section({ title, action, children, style }: { title?: string; action?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const heading = title ? (
    <Txt accessibilityRole="header" style={{ marginBottom: action ? 0 : 8, paddingHorizontal: 4, fontSize: 18, lineHeight: 22, fontWeight: "700", flexShrink: 1 }}>
      {title}
    </Txt>
  ) : null;
  return (
    <View style={[{ marginBottom: 24 }, style]}>
      {/* un'azione a destra del titolo (dalla 0.26.0), es. il «…» di «Chi ha dato aura» */}
      {action ? (
        <View style={{ marginBottom: 8, minHeight: 22, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          {heading}
          {action}
        </View>
      ) : (
        heading
      )}
      {children}
    </View>
  );
}

/** Altezza della barra in alto (sotto la zona sicura): il contenuto parte da qui. */
export const TOP_BAR_HEIGHT = 60;

/** Spazio da lasciare in fondo per la capsula in basso (--tabbar-space della webapp). */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  return 64 + Math.max(12, insets.bottom - 8) + 8;
}
