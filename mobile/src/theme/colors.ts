import { useMemo } from "react";
import { Platform, useColorScheme, type TextStyle } from "react-native";

/**
 * Colori dell'app: gli stessi token della webapp (src/client/styles/index.css, STILE-AURA.md), tema chiaro e scuro.
 * I `color-mix` del CSS sono già calcolati qui. Se cambia un colore nella webapp, va cambiato anche qui.
 */
const BRAND = "#6b4fd8";

const light = {
  scheme: "light" as "light" | "dark",
  brand: BRAND,
  brandInk: "#5338b8",
  brandLight: "#b5a4ff",
  brandStrong: "#5640b6",
  brandSoft: "#eae6fa",
  canvas: "#e9eaee",
  card: "#ffffff",
  field: "#ffffff",
  ink: "#1d182d",
  muted: "#4f4b5a",
  line: "#e7e6ec",
  fill: "#efeef3",
  fillStrong: "#e0dee8",
  /** bg-ink/[.07] della webapp: grigio dei pulsanti secondari e della selezione. */
  inkSoft: "rgba(29, 24, 45, 0.07)",
  bad: "#d03b3b",
  badInk: "#a32020",
  badSoft: "#fdeaea",
  warnInk: "#8a5a00",
  warnSoft: "#fdf4e3",
  up: "#16a34a",
  upInk: "#0f7a37",
  upSoft: "#e6f6ec",
  down: "#dc2626",
  downInk: "#b21d1d",
  downSoft: "#fdeaea",
  /** Lo sfondo con le macchie di colore (body::before). */
  wallA: "rgba(181, 164, 255, 0.3)",
  wallB: "rgba(42, 120, 214, 0.17)",
  wallC: "rgba(222, 214, 186, 0.38)",
  /** Vetro (.glass e .glass-strong). */
  glassBg: "rgba(255, 255, 255, 0.7)",
  glassBgStrong: "rgba(255, 255, 255, 0.82)",
  glassEdge: "rgba(255, 255, 255, 0.85)",
  glassLine: "rgba(24, 18, 40, 0.07)",
  glassShadow: "0 12px 32px -12px rgba(28, 20, 60, 0.28), 0 2px 8px -2px rgba(28, 20, 60, 0.08)",
};

export type Palette = typeof light;

const dark: Palette = {
  ...light,
  scheme: "dark",
  brandInk: "#b5a4ff",
  brandSoft: "#271e49",
  canvas: "#100e17",
  card: "#1a1820",
  field: "#1b1922",
  ink: "#eeecf3",
  muted: "#b0abbd",
  line: "#2e2b36",
  fill: "#22202a",
  fillStrong: "#2f2c38",
  inkSoft: "rgba(238, 236, 243, 0.07)",
  bad: "#e05c5c",
  badInk: "#ff938b",
  badSoft: "#3a1e1e",
  warnInk: "#f5bd4a",
  warnSoft: "#322713",
  up: "#22c55e",
  upInk: "#5fdc8c",
  upSoft: "#14301f",
  down: "#ef4444",
  downInk: "#ff8a8a",
  downSoft: "#3a1c1c",
  wallA: "rgba(107, 79, 216, 0.22)",
  wallB: "rgba(40, 100, 200, 0.16)",
  wallC: "transparent",
  glassBg: "rgba(42, 39, 50, 0.66)",
  glassBgStrong: "rgba(40, 37, 48, 0.84)",
  glassEdge: "rgba(255, 255, 255, 0.17)",
  glassLine: "rgba(0, 0, 0, 0.35)",
  glassShadow: "0 14px 36px -12px rgba(0, 0, 0, 0.7), 0 2px 8px -2px rgba(0, 0, 0, 0.4)",
};

/** Il riquadro scuro (.hero-surface): uguale nei due temi. */
export const hero = {
  from: "#271f45",
  to: "#161227",
  glowA: "rgba(181, 164, 255, 0.34)",
  glowB: "rgba(42, 120, 214, 0.22)",
  upInk: "#5fdc8c",
  downInk: "#ff8a8a",
  muted: "rgba(255, 255, 255, 0.75)",
  tile: "rgba(255, 255, 255, 0.1)",
};

export const brand = { hex: BRAND };

/** I colori del tema di adesso (chiaro o scuro, come il sistema). */
export function useColors(): Palette {
  const scheme = useColorScheme();
  return scheme === "dark" ? dark : light;
}

/** Il carattere della webapp: ui-rounded (SF Pro Rounded) su iOS, quello di sistema altrove. */
export const font: TextStyle = Platform.OS === "ios" ? { fontFamily: "ui-rounded" } : {};

/** Lo sfondo con le macchie (body::before della webapp), come backgroundImage di React Native. */
export function useWall() {
  const c = useColors();
  return useMemo(
    () => ({
      backgroundColor: c.canvas,
      experimental_backgroundImage: [
        `radial-gradient(70% 45% at 0% 0%, ${c.wallA}, transparent 70%)`,
        `radial-gradient(65% 40% at 100% 4%, ${c.wallB}, transparent 72%)`,
        `radial-gradient(80% 45% at 50% 100%, ${c.wallC}, transparent 70%)`,
      ].join(", "),
    }),
    [c],
  );
}
