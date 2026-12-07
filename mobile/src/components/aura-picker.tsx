import { parseShorthand, VOTE_LIMIT } from "@shared/aura";
import { useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { font, useColors } from "@/theme/colors";
import { ArrowDownIcon, ArrowUpIcon } from "./icons";
import { Txt } from "./ui";

export type VoteParse = { ok: true; value: string } | { ok: false; error: string | null };

/** Segno e testo scritto → valore esatto (stringa intera) o errore. Accetta anche 1k o 0,5k. Come `evaluate` della webapp. */
export function evaluate(sign: 1 | -1, text: string): VoteParse {
  if (!text.trim()) return { ok: false, error: null };
  const abs = parseShorthand(text);
  if (abs === null) return { ok: false, error: "Valore non valido. Usa numeri interi, es. 150 o 2.500." };
  if (abs > VOTE_LIMIT) return { ok: false, error: "Il massimo è 1.000 (in positivo o in negativo)." };
  return { ok: true, value: (sign === 1 ? abs : -abs).toString() };
}

/** L'aggiunta già data (stringa decimale) → direzione e cifra da mostrare. */
function splitInitial(initial?: string | null): { sign: 1 | -1; text: string } {
  if (!initial) return { sign: 1, text: "" };
  const v = BigInt(initial);
  return { sign: v < 0n ? -1 : 1, text: (v < 0n ? -v : v).toString() };
}

const numberStyle = { fontSize: 40, lineHeight: 50, fontWeight: "800", letterSpacing: -1.2, fontVariant: ["tabular-nums"] } as const;

const PRESETS: Array<[label: string, value: string]> = [
  ["10", "10"],
  ["50", "50"],
  ["100", "100"],
  ["250", "250"],
  ["500", "500"],
  ["1.000", "1000"],
];

/**
 * Scelta dell'aura, come AuraPicker della webapp: «Dai aura» (verde) e «Togli aura» (rosso), sotto il numero
 * grande che è un campo (si scrive a mano, anche 1k; un «-» all'inizio sceglie «Togli»), l'eventuale errore e
 * sei cifre pronte. Massimo ±1.000. `initial` è l'aggiunta già data.
 */
export function AuraPicker({ onChange, initial }: { onChange: (parsed: VoteParse) => void; initial?: string | null }) {
  const c = useColors();
  const [sign, setSign] = useState<1 | -1>(() => splitInitial(initial).sign);
  const [text, setText] = useState(() => splitInitial(initial).text);
  // larghezza del numero scritto, misurata con un testo invisibile (field-sizing: content della webapp)
  const [width, setWidth] = useState(30);
  const parsed = evaluate(sign, text);
  const up = sign === 1;

  function update(next: { sign?: 1 | -1; text?: string }) {
    let s = next.sign ?? sign;
    let t = next.text ?? text;
    const m = /^\s*([+\-−–])/.exec(t);
    if (m) {
      s = m[1] === "+" ? 1 : -1;
      t = t.slice(m[0].length);
    }
    setSign(s);
    setText(t);
    onChange(evaluate(s, t));
  }

  const error = !parsed.ok && parsed.error ? parsed.error : null;
  const ink = up ? c.upInk : c.downInk;

  return (
    <View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Dai o togli aura" style={{ flexDirection: "row", gap: 8 }}>
        {([1, -1] as const).map((s) => {
          const on = sign === s;
          const Icon = s === 1 ? ArrowUpIcon : ArrowDownIcon;
          const solid = s === 1 ? c.up : c.down;
          const color = on ? "#fff" : c.muted;
          return (
            <Pressable
              key={s}
              onPress={() => update({ sign: s })}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => ({
                flex: 1,
                height: 48,
                borderRadius: 16,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                backgroundColor: on ? solid : c.fill,
                boxShadow: on ? `0 8px 18px -10px ${solid}` : undefined,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              })}
            >
              <Icon size={20} color={color} strokeWidth={2.6} />
              <Txt style={{ color, fontSize: 17, fontWeight: "700" }}>{s === 1 ? "Dai aura" : "Togli aura"}</Txt>
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
        <Txt
          accessible={false}
          onLayout={(e) => setWidth(Math.ceil(e.nativeEvent.layout.width) + 2)}
          style={[numberStyle, { position: "absolute", opacity: 0 }]}
        >
          {text || "0"}
        </Txt>
        <Txt accessible={false} style={{ fontSize: 40, lineHeight: 50, fontWeight: "800", color: text ? ink : "transparent" }}>
          {up ? "+" : "−"}
        </Txt>
        <TextInput
          value={text}
          onChangeText={(t) => update({ text: t })}
          placeholder="0"
          placeholderTextColor={c.scheme === "dark" ? "rgba(176, 171, 189, 0.5)" : "rgba(79, 75, 90, 0.5)"}
          keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "default"}
          returnKeyType="done"
          autoCorrect={false}
          autoCapitalize="none"
          autoComplete="off"
          textContentType="none"
          accessibilityLabel="Quanta aura"
          accessibilityHint={error ?? undefined}
          style={[font, numberStyle, { width, padding: 0, textAlign: "center", height: 52, color: ink }]}
        />
      </View>
      {error ? (
        <Txt accessibilityLiveRegion="polite" style={{ textAlign: "center", fontSize: 14, fontWeight: "600", color: c.badInk }}>
          {error}
        </Txt>
      ) : null}

      <View accessibilityLabel="Cifre pronte" style={{ marginTop: 10, flexDirection: "row", gap: 6 }}>
        {PRESETS.map(([label, value]) => {
          const on = parsed.ok && text === value;
          return (
            <Pressable
              key={value}
              onPress={() => update({ text: value })}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={({ pressed }) => ({
                flex: 1,
                height: 44,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: on ? (up ? c.upSoft : c.downSoft) : c.fill,
                // ring-2 della webapp: l'anello sta fuori dal riquadro e non ruba spazio alla cifra
                boxShadow: on ? `0 0 0 2px ${up ? c.up : c.down}` : undefined,
                transform: [{ scale: pressed ? 0.95 : 1 }],
              })}
            >
              <Txt style={{ fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"], color: on ? ink : c.ink }}>{label}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
