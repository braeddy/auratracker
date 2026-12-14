import { useEffect, useState, type ReactNode } from "react";
import { CloseIcon } from "./icons";
import { cx } from "./ui";

export interface StorySlide {
  key: string;
  body: ReactNode;
}

/**
 * Schermate a tutto schermo come le storie di Instagram (dalla 2.27.0): barre in alto, tocco a destra per andare
 * avanti, a sinistra (il primo terzo) per tornare indietro; frecce ed Esc da tastiera. Niente pulsanti in basso.
 * La usano il bilancio di fine stagione e il tutorial. `onEnd`, se c'è, scatta toccando avanti sull'ultima schermata.
 * Link e pulsanti dentro le schermate devono fermare il clic (`stopPropagation`), sennò cambiano anche schermata.
 */
export function Story({
  slides,
  label,
  ariaLabel,
  closeLabel,
  onClose,
  onEnd,
}: {
  slides: StorySlide[];
  label: ReactNode;
  ariaLabel: string;
  closeLabel: string;
  onClose: () => void;
  onEnd?: () => void;
}) {
  const [i, setI] = useState(0);
  const at = Math.min(i, slides.length - 1);
  const slide = slides[at]!;
  const last = at === slides.length - 1;

  const go = (d: number) => {
    if (d > 0 && last) onEnd?.();
    else setI((n) => Math.max(0, Math.min(slides.length - 1, n + d)));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") {
        if (i >= slides.length - 1) onEnd?.();
        else setI((n) => Math.min(slides.length - 1, n + 1));
      } else if (e.key === "ArrowLeft") setI((n) => Math.max(0, n - 1));
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [i, slides.length, onClose, onEnd]);

  return (
    <div
      className="hero-surface animate-fade-in fixed inset-0 z-50 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div className="flex gap-1 px-4 pt-3" aria-hidden>
        {slides.map((s, n) => (
          <span key={s.key} className={cx("h-1 flex-1 rounded-full transition-colors duration-300", n <= at ? "bg-white" : "bg-white/25")} />
        ))}
      </div>
      <div className="flex items-center justify-between px-4 pt-3">
        <p className="text-sm font-semibold text-white/75" aria-live="polite">
          {label}
          <span className="sr-only">
            {" "}
            · {at + 1} di {slides.length}
          </span>
        </p>
        <button type="button" onClick={onClose} aria-label={closeLabel} className="grid size-11 place-items-center rounded-full bg-white/10 text-white transition-transform duration-300 ease-spring active:scale-90">
          <CloseIcon className="size-5" />
        </button>
      </div>
      {/* tocca a destra per andare avanti, a sinistra per tornare indietro */}
      <div
        className="relative flex flex-1 cursor-pointer flex-col justify-center overflow-y-auto px-6 pt-4 pb-10 select-none"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          go(e.clientX - rect.left < rect.width / 3 ? -1 : 1);
        }}
      >
        <div key={slide.key} className="animate-rise-in mx-auto w-full max-w-md">
          {slide.body}
        </div>
      </div>
      {/* per lettori di schermo e tastiera: i tocchi sui lati non si vedono come pulsanti */}
      <div className="sr-only">
        <button type="button" onClick={() => go(-1)} disabled={at === 0}>
          Schermata precedente
        </button>
        <button type="button" onClick={() => go(1)} disabled={last && !onEnd}>
          Schermata successiva
        </button>
      </div>
    </div>
  );
}
