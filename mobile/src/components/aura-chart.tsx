import type { AuraPoint } from "@shared/types";
import { useId, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from "react-native-svg";
import { formatCompact } from "@/lib/format";
import { useColors } from "@/theme/colors";
import { Txt } from "./ui";

const H = 168;
const PAD_TOP = 18;
const PAD_BOTTOM = 14;
const PAD_X = 10;

/**
 * Andamento dell'aura in questa stagione, come AuraChart della webapp: linea morbida (spline monotona), un passo
 * per movimento alla stessa distanza, area sfumata fino allo zero, zero tratteggiato, pallino sul valore di adesso.
 * Il disegno usa valori approssimati, le etichette i BigInt esatti. Larghezza misurata con onLayout.
 */
export function AuraChart({ points }: { points: AuraPoint[] }) {
  const c = useColors();
  const [W, setW] = useState(0);
  const gradientId = `aura${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  if (points.length < 2) {
    return <Txt style={{ paddingVertical: 32, textAlign: "center", color: c.muted }}>Ancora nessuna variazione d'aura.</Txt>;
  }

  const values = points.map((p) => Number(p.total));
  const minV = Math.min(0, ...values);
  const maxV = Math.max(0, ...values);
  const span = maxV - minV || 1;
  const width = Math.max(160, W);
  const x = (i: number) => PAD_X + (i / (points.length - 1)) * (width - 2 * PAD_X);
  const y = (v: number) => PAD_TOP + (1 - (v - minV) / span) * (H - PAD_TOP - PAD_BOTTOM);
  const xy = values.map((v, i) => [x(i), y(v)] as const);
  const line = smoothPath(xy);
  const zeroY = y(0);
  const area = `${line} L ${xy.at(-1)![0]} ${zeroY} L ${xy[0]![0]} ${zeroY} Z`;

  const last = BigInt(points.at(-1)!.total);
  const up = last >= 0n;
  const color = up ? c.up : c.down;
  let maxBig = 0n;
  let minBig = 0n;
  for (const p of points) {
    const v = BigInt(p.total);
    if (v > maxBig) maxBig = v;
    if (v < minBig) minBig = v;
  }
  const [lx, ly] = xy.at(-1)!;
  const moves = points.length - 1;
  const range = [maxBig > 0n ? `max ${formatCompact(maxBig, true)}` : "", minBig < 0n ? `min ${formatCompact(minBig, true)}` : ""].filter(Boolean).join(" · ");

  return (
    <View>
      <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={{ height: H }} accessible accessibilityRole="image" accessibilityLabel="Andamento dell'aura nel tempo">
        {W > 0 ? (
          <Svg width={width} height={H} style={{ overflow: "visible" }}>
            <Defs>
              <LinearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={up ? 0.28 : 0.04} />
                <Stop offset="1" stopColor={color} stopOpacity={up ? 0.02 : 0.28} />
              </LinearGradient>
            </Defs>
            <Line x1={PAD_X} x2={width - PAD_X} y1={zeroY} y2={zeroY} stroke={c.line} strokeWidth={1.5} strokeDasharray="3 5" strokeLinecap="round" />
            <Path d={area} fill={`url(#${gradientId})`} />
            <Path d={line} fill="none" stroke={color} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
            <Circle cx={lx} cy={ly} r={10} fill={color} opacity={0.18} />
            <Circle cx={lx} cy={ly} r={5} fill={color} stroke={c.card} strokeWidth={2.5} />
          </Svg>
        ) : null}
        {/* lo zero, a sinistra sopra la riga tratteggiata (solo se il grafico scende anche sotto) */}
        {W > 0 && minV < 0 && maxV > 0 ? (
          <Txt pointerEvents="none" style={{ position: "absolute", left: 4, top: zeroY - 18, fontSize: 12, color: c.muted, fontVariant: ["tabular-nums"] }}>
            0
          </Txt>
        ) : null}
      </View>
      <View style={{ marginTop: 12, flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
        <Txt style={{ fontSize: 14, color: c.muted, fontVariant: ["tabular-nums"] }}>
          {moves} {moves === 1 ? "movimento" : "movimenti"}
        </Txt>
        <Txt style={{ fontSize: 14, color: c.muted, fontVariant: ["tabular-nums"] }}>{range}</Txt>
      </View>
    </View>
  );
}

/** Curva morbida che passa per tutti i punti senza superarli (spline monotona, Fritsch–Carlson), come nella webapp. */
function smoothPath(pts: ReadonlyArray<readonly [number, number]>) {
  const n = pts.length;
  if (n === 2) return `M ${pts[0]![0]} ${pts[0]![1]} L ${pts[1]![0]} ${pts[1]![1]}`;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1]![0] - pts[i]![0]);
    slope.push((pts[i + 1]![1] - pts[i]![1]) / (dx[i] || 1));
  }
  const m: number[] = [slope[0]!];
  for (let i = 1; i < n - 1; i++) m.push(slope[i - 1]! * slope[i]! <= 0 ? 0 : (slope[i - 1]! + slope[i]!) / 2);
  m.push(slope[n - 2]!);
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i]! / slope[i]!;
    const b = m[i + 1]! / slope[i]!;
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * slope[i]!;
      m[i + 1] = t * b * slope[i]!;
    }
  }
  let d = `M ${pts[0]![0]} ${pts[0]![1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    const h = dx[i]! / 3;
    d += ` C ${x0 + h} ${y0 + m[i]! * h} ${x1 - h} ${y1 - m[i + 1]! * h} ${x1} ${y1}`;
  }
  return d;
}
