import { useEffect, useRef, useState } from "react";
import { formatCompact, formatFull } from "../../shared/aura";
import { usePrefs } from "../lib/prefs";
import { cx } from "./ui";

/**
 * Numero dell'aura: formato compatto ("2,5 Mld"), tocca per il valore completo ("2.500.000.000").
 * Quando cambia fa un breve conteggio animato e un "pop"; il valore finale mostrato è sempre quello esatto (BigInt).
 */
export function AuraNumber({
  value,
  signed = false,
  colored = false,
  className,
  full: alwaysFull = false,
  compact = false,
}: {
  value: string;
  signed?: boolean;
  colored?: boolean;
  className?: string;
  full?: boolean;
  /** Spazi stretti (es. il podio): compatto anche con "numeri per esteso" attivo. */
  compact?: boolean;
}) {
  const prefs = usePrefs();
  // Tocco = passa all'altro formato rispetto a quello predefinito (impostazione "numeri per esteso").
  const [toggled, setToggled] = useState(false);
  const showFull = alwaysFull || (!compact && prefs.fullNumbers) !== toggled;
  const [display, setDisplay] = useState<string | null>(null);
  const [pop, setPop] = useState(false);
  const prev = useRef(value);

  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value || prefs.reduceMotion) return;
    const a = Number(from);
    const b = Number(value);
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 600);
      const eased = 1 - Math.pow(1 - k, 3);
      if (k < 1) {
        // Durante l'animazione basta l'approssimazione; alla fine si torna al BigInt esatto.
        const approx = BigInt(Math.round(a + (b - a) * eased));
        setDisplay(showFull ? formatFull(approx, signed) : formatCompact(approx, signed));
        raf = requestAnimationFrame(tick);
      } else {
        setDisplay(null);
        setPop(true);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, signed, showFull, prefs.reduceMotion]);

  useEffect(() => {
    if (!pop) return;
    const t = setTimeout(() => setPop(false), 400);
    return () => clearTimeout(t);
  }, [pop]);

  const big = BigInt(value);
  const text = display ?? (showFull ? formatFull(big, signed) : formatCompact(big, signed));
  const color = colored ? (big > 0n ? "text-up-ink" : big < 0n ? "text-down-ink" : "text-muted") : undefined;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!alwaysFull) setToggled((s) => !s);
      }}
      title={formatFull(big, signed) + " aura"}
      aria-label={`${formatFull(big, signed)} aura`}
      className={cx(
        // Bangers ha un peso solo: niente grassetto finto, un filo di spazio tra le cifre
        "inline-block max-w-full font-aura font-normal tracking-[0.03em] tabular-nums [font-synthesis:none] [overflow-wrap:anywhere] transition-transform",
        pop && "animate-bump",
        color,
        className,
      )}
    >
      {text}
    </button>
  );
}
