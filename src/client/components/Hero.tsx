import type { ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "./ui";

/** Il riquadro scuro con la luce dentro: uno solo per pagina, in cima. */
export function Hero({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("hero-surface mb-6 rounded-3xl p-5 pt-6", className)}>{children}</section>;
}

export function HeroLabel({ children }: { children: ReactNode }) {
  return <p className="text-base text-white/75">{children}</p>;
}

/** Il numero più importante della pagina. */
export const heroNumberClass = "text-[min(3.75rem,15vw)] leading-[0.95] font-extrabold tracking-[-0.035em] tabular-nums";

/** Il numero dell'aura nel riquadro scuro: stesso spazio del numero eroe, nel carattere dell'aura (Unbounded è largo: un filo più piccolo). */
export const heroAuraClass = "text-[min(3.25rem,13vw)] leading-[1.05] tabular-nums";

/** Barra a tubo che si riempie come un liquido all'apertura (la «firma» dell'app). */
export function HeroBar({ pct, label }: { pct: number; label: string }) {
  const v = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/12" role="meter" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="h-full origin-left animate-fill-in rounded-full bg-hero-accent" style={{ width: `${v}%` }} />
    </div>
  );
}

/** Pulsanti scorciatoia in fondo al riquadro scuro: icona sopra il nome. Massimo 3 per riga. */
export function HeroShortcuts({ items }: { items: Array<{ to: string; icon: ReactNode; label: string }> }) {
  return (
    <div className={cx("mt-5 grid gap-2", items.length === 2 || items.length === 4 ? "grid-cols-2" : "grid-cols-3")}>
      {items.map((it) => (
        <Link
          key={it.to}
          to={it.to}
          className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/10 px-2 py-2 text-center text-sm font-semibold transition-[transform,background-color] duration-300 ease-spring hover:bg-white/15 active:scale-[.97]"
        >
          {it.icon}
          {it.label}
        </Link>
      ))}
    </div>
  );
}
