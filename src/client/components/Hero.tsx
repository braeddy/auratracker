import type { ReactNode } from "react";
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

/** Barra a tubo che si riempie come un liquido all'apertura (la «firma» dell'app). */
export function HeroBar({ pct, label }: { pct: number; label: string }) {
  const v = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/12" role="meter" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="h-full origin-left animate-fill-in rounded-full bg-hero-accent" style={{ width: `${v}%` }} />
    </div>
  );
}
