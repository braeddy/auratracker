import { formatCompact } from "../../shared/aura";
import type { AuraPoint } from "../../shared/types";
import { useNow } from "../lib/time";

/**
 * Grafico a gradini dell'aura nel tempo, in SVG puro (niente librerie).
 * Per disegnare bastano valori approssimati: le etichette usano comunque i BigInt esatti.
 */
export function AuraChart({ points }: { points: AuraPoint[] }) {
  const now = useNow(60_000);
  const W = 320;
  const H = 140;
  const PAD = 8;
  if (points.length < 2) {
    return <p className="py-8 text-center text-base text-muted">Ancora nessuna variazione d'aura.</p>;
  }
  const values = points.map((p) => Number(p.total));
  const t0 = points[0]!.t;
  const t1 = Math.max(points.at(-1)!.t, now);
  const minV = Math.min(0, ...values);
  const maxV = Math.max(0, ...values);
  const span = maxV - minV || 1;
  const x = (t: number) => PAD + ((t - t0) / (t1 - t0 || 1)) * (W - 2 * PAD);
  const y = (v: number) => PAD + (1 - (v - minV) / span) * (H - 2 * PAD);

  let d = `M ${x(points[0]!.t)} ${y(values[0]!)}`;
  for (let i = 1; i < points.length; i++) d += ` H ${x(points[i]!.t)} V ${y(values[i]!)}`;
  d += ` H ${x(t1)}`;
  const area = `${d} V ${y(0)} H ${x(t0)} Z`; // area tra la curva e lo zero
  const last = values.at(-1)!;
  const up = last >= 0;

  let maxBig = BigInt(points[0]!.total);
  let minBig = maxBig;
  for (const p of points) {
    const v = BigInt(p.total);
    if (v > maxBig) maxBig = v;
    if (v < minBig) minBig = v;
  }

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full" role="img" aria-label="Andamento dell'aura nel tempo">
        <defs>
          <linearGradient id="aura-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={up ? "var(--color-up)" : "var(--color-down)"} stopOpacity="0.3" />
            <stop offset="100%" stopColor={up ? "var(--color-up)" : "var(--color-down)"} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={PAD} x2={W - PAD} y1={y(0)} y2={y(0)} stroke="var(--color-fill-strong)" strokeDasharray="4 4" />
        <path d={area} fill="url(#aura-fill)" />
        <path d={d} fill="none" stroke={up ? "var(--color-up)" : "var(--color-down)"} strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx={x(t1)} cy={y(last)} r="4.5" fill={up ? "var(--color-up)" : "var(--color-down)"} stroke="var(--color-card)" strokeWidth="2" />
      </svg>
      <figcaption className="mt-1 flex justify-between text-sm text-muted tabular-nums">
        <span>min {formatCompact(minBig, true)}</span>
        <span>max {formatCompact(maxBig, true)}</span>
      </figcaption>
    </figure>
  );
}
