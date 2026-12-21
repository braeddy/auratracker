import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { formatCompact, formatFull } from "../../shared/aura";
import { formatPointTime, historyDeltas } from "../../shared/auraStats";
import type { AuraPoint } from "../../shared/types";
import { cx } from "./ui";

const H = 168;
const PAD_TOP = 18;
const PAD_BOTTOM = 14;
const PAD_X = 10;

/**
 * Andamento dell'aura, in SVG puro (niente librerie).
 * Dalla 2.4.0 una linea morbida invece dei gradini: ogni movimento è un passo alla stessa distanza dal
 * precedente (in base al tempo i movimenti vicini si ammucchiavano in gradini minuscoli), con una sola
 * riga tratteggiata sullo zero e il valore di adesso in fondo. Il disegno usa valori approssimati,
 * le etichette i BigInt esatti. La larghezza è quella vera della scheda, così cerchi e testo non si deformano.
 *
 * Dalla 2.33.0 è interattivo: in alto l'aura di adesso e quanto è cambiata nel periodo (`caption`);
 * trascinando il dito (o passando con il mouse) una linea verticale si ferma sul movimento più vicino e in alto
 * compaiono l'aura esatta di quel momento, data e ora e la variazione. `touch-action: pan-y` lascia
 * scorrere la pagina in verticale; quando si stacca il dito torna il valore di adesso.
 */
export function AuraChart({ points, caption }: { points: AuraPoint[]; caption: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(320);
  const [active, setActive] = useState<number | null>(null);
  const dragging = useRef(false);
  const gradientId = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.max(160, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // cambiando periodo il punto toccato non vale più (azzerato durante il render, senza effetto)
  const [seen, setSeen] = useState(points);
  if (seen !== points) {
    setSeen(points);
    setActive(null);
  }

  if (points.length < 2) {
    return <p className="py-8 text-center text-base text-muted">{points.length === 1 ? "Nessun movimento in questo periodo." : "Ancora nessuna variazione d'aura."}</p>;
  }

  const values = points.map((p) => Number(p.total));
  const minV = Math.min(0, ...values);
  const maxV = Math.max(0, ...values);
  const span = maxV - minV || 1;
  const x = (i: number) => PAD_X + (i / (points.length - 1)) * (W - 2 * PAD_X);
  const y = (v: number) => PAD_TOP + (1 - (v - minV) / span) * (H - PAD_TOP - PAD_BOTTOM);
  const xy = values.map((v, i) => [x(i), y(v)] as const);
  const line = smoothPath(xy);
  const zeroY = y(0);
  const area = `${line} L ${xy.at(-1)![0]} ${zeroY} L ${xy[0]![0]} ${zeroY} Z`;

  const last = BigInt(points.at(-1)!.total);
  const up = last >= 0n;
  const color = up ? "var(--color-up)" : "var(--color-down)";
  let maxBig = 0n;
  let minBig = 0n;
  for (const p of points) {
    const v = BigInt(p.total);
    if (v > maxBig) maxBig = v;
    if (v < minBig) minBig = v;
  }
  const [lx, ly] = xy.at(-1)!;
  const moves = points.length - 1;

  // In alto: il punto toccato, oppure adesso e la variazione nel periodo.
  const deltas = historyDeltas(points);
  const shown = active ?? points.length - 1;
  const shownTotal = BigInt(points[shown]!.total);
  const change = active === null ? last - BigInt(points[0]!.total) : active === 0 ? null : deltas[active]!;
  const [ax, ay] = active === null ? [0, 0] : xy[active]!;

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const k = (e.clientX - rect.left - PAD_X) / (rect.width - 2 * PAD_X);
    setActive(Math.max(0, Math.min(points.length - 1, Math.round(k * (points.length - 1)))));
  };

  return (
    <figure>
      <div className="mb-3 flex min-h-14 flex-col justify-end" aria-live="polite">
        <span className={cx("text-[1.75rem] leading-tight font-extrabold tracking-tight tabular-nums", shownTotal < 0n ? "text-down-ink" : "text-ink")}>{formatFull(shownTotal)}</span>
        <span className="text-sm text-muted tabular-nums">
          {active === null ? (
            <>
              <span className={cx("font-semibold", change! > 0n ? "text-up-ink" : change! < 0n ? "text-down-ink" : "")}>{formatFull(change!, true)}</span> {caption}
            </>
          ) : (
            <>
              {active === 0 && points[0]!.total === "0" ? "Inizio" : formatPointTime(points[active]!.t)}
              {change !== null && (
                <>
                  {" · "}
                  <span className={cx("font-semibold", change > 0n ? "text-up-ink" : change < 0n ? "text-down-ink" : "")}>{formatFull(change, true)}</span>
                </>
              )}
            </>
          )}
        </span>
      </div>
      <div
        ref={ref}
        className="relative cursor-crosshair touch-pan-y select-none"
        onPointerDown={(e) => {
          dragging.current = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* il tocco va avanti anche senza cattura */
          }
          pick(e);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" || dragging.current) pick(e);
        }}
        onPointerUp={(e) => {
          dragging.current = false;
          if (e.pointerType !== "mouse") setActive(null);
        }}
        onPointerCancel={() => {
          dragging.current = false;
          setActive(null);
        }}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="block overflow-visible" role="img" aria-label="Andamento dell'aura nel tempo: trascina per vedere ogni momento">
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={up ? 0.28 : 0.04} />
              <stop offset="100%" stopColor={color} stopOpacity={up ? 0.02 : 0.28} />
            </linearGradient>
          </defs>
          <line x1={PAD_X} x2={W - PAD_X} y1={zeroY} y2={zeroY} stroke="var(--color-line)" strokeWidth="1.5" strokeDasharray="3 5" strokeLinecap="round" />
          <path d={area} fill={`url(#${gradientId})`} />
          <path d={line} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
          {active === null ? (
            <>
              <circle cx={lx} cy={ly} r="10" fill={color} opacity="0.18" />
              <circle cx={lx} cy={ly} r="5" fill={color} stroke="var(--color-card)" strokeWidth="2.5" />
            </>
          ) : (
            <>
              <line x1={ax} x2={ax} y1={0} y2={H} stroke="var(--color-muted)" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
              <circle cx={ax} cy={ay} r="10" fill={color} opacity="0.18" />
              <circle cx={ax} cy={ay} r="6" fill={color} stroke="var(--color-card)" strokeWidth="2.5" />
            </>
          )}
        </svg>
        {/* lo zero, a sinistra sopra la riga tratteggiata (solo se il grafico scende anche sotto) */}
        {minV < 0 && maxV > 0 && (
          <span className="pointer-events-none absolute left-1 -translate-y-full text-xs text-muted tabular-nums" style={{ top: zeroY - 2 }}>
            0
          </span>
        )}
      </div>
      <figcaption className="mt-3 flex items-baseline justify-between gap-3 text-sm text-muted tabular-nums">
        <span className="whitespace-nowrap">
          {moves} {moves === 1 ? "movimento" : "movimenti"}
        </span>
        <span className="whitespace-nowrap">
          {maxBig > 0n && <>max {formatCompact(maxBig, true)}</>}
          {maxBig > 0n && minBig < 0n && " · "}
          {minBig < 0n && <>min {formatCompact(minBig, true)}</>}
        </span>
      </figcaption>
    </figure>
  );
}

/** Curva morbida che passa per tutti i punti senza superarli (spline monotona, Fritsch–Carlson). */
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
