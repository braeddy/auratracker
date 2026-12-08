import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "./icons";

/** Di quanto bisogna trascinare verso il basso perché la foto si chiuda (dalla 1.7.1). */
const CLOSE_DRAG = 90;
/** Di quanto bisogna trascinare di lato per passare alla foto accanto (dalla 2.18.0). */
const SWIPE = 60;

export interface ViewerItem {
  src: string;
  alt: string;
}

/**
 * Foto a tutto schermo. Si chiude con la X, toccando lo sfondo, con Esc o trascinandola verso il basso
 * (dalla 1.7.1): la foto segue il dito e lo sfondo schiarisce; sotto la soglia torna al suo posto.
 * Con due dita o con la pagina ingrandita il trascinamento non conta, così lo zoom resta libero.
 * Con più foto (dalla 2.18.0) si passa all'altra trascinando di lato, con le frecce o con i tasti ← →;
 * in alto il numero («2/4»).
 */
export function MediaViewer({
  items,
  index: startIndex = 0,
  onIndexChange,
  onClose,
}: {
  items: ViewerItem[];
  index?: number;
  onIndexChange?: (index: number) => void;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(startIndex);
  const [drag, setDrag] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState<"down" | "side" | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const many = items.length > 1;
  const item = items[Math.min(index, items.length - 1)]!;

  const show = (i: number) => {
    if (i < 0 || i >= items.length) return;
    setIndex(i);
    onIndexChange?.(i);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const i = index + (e.key === "ArrowRight" ? 1 : -1);
        if (i < 0 || i >= items.length) return;
        setIndex(i);
        onIndexChange?.(i);
      }
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, index, items.length, onIndexChange]);

  const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || zoomed()) {
      start.current = null;
      return;
    }
    start.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!start.current || e.touches.length !== 1) {
      start.current = null;
      setDragging(null);
      setDrag(0);
      setDragX(0);
      return;
    }
    const dy = e.touches[0]!.clientY - start.current.y;
    const dx = e.touches[0]!.clientX - start.current.x;
    if (!dragging) {
      // di lato, con più foto: si passa all'altra; verso il basso: si chiude
      if (many && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) setDragging("side");
      else if (dy >= 8 && Math.abs(dx) <= dy) setDragging("down");
      else return;
    }
    if (dragging === "side" || (!dragging && many && Math.abs(dx) > Math.abs(dy))) {
      // al primo o all'ultimo la foto resiste
      const edge = (dx > 0 && index === 0) || (dx < 0 && index === items.length - 1);
      setDragX(edge ? dx / 3 : dx);
    } else setDrag(Math.max(0, dy));
  };
  const onTouchEnd = () => {
    const was = dragging;
    start.current = null;
    setDragging(null);
    if (was === "down" && drag > CLOSE_DRAG) onClose();
    else if (was === "side" && Math.abs(dragX) > SWIPE) show(index + (dragX < 0 ? 1 : -1));
    setDrag(0);
    setDragX(0);
  };

  const fade = Math.min(drag / 400, 0.7);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.alt}
      className="animate-fade-in fixed inset-0 z-50 flex touch-pinch-zoom items-center justify-center"
      style={{ backgroundColor: `rgb(0 0 0 / ${1 - fade})` }}
      onClick={onClose}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <img
        key={item.src}
        src={item.src}
        alt={item.alt}
        className={`max-h-full max-w-full touch-pinch-zoom object-contain select-none ${dragging ? "" : "transition-transform duration-300 ease-spring"}`}
        style={
          drag ? { transform: `translateY(${drag}px) scale(${1 - Math.min(drag / 1500, 0.2)})` } : dragX ? { transform: `translateX(${dragX}px)` } : undefined
        }
        draggable={false}
        onClick={(e) => e.stopPropagation()}
      />
      {many && (
        <>
          <span className="absolute top-[calc(max(0.75rem,env(safe-area-inset-top))+var(--top-clear,0px)+0.625rem)] left-1/2 -translate-x-1/2 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold text-white tabular-nums backdrop-blur">
            {index + 1}/{items.length}
          </span>
          {index > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                show(index - 1);
              }}
              aria-label="Foto precedente"
              className="absolute top-1/2 left-3 hidden size-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur pointer-fine:grid"
            >
              <ChevronLeftIcon className="size-6" />
            </button>
          )}
          {index < items.length - 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                show(index + 1);
              }}
              aria-label="Foto successiva"
              className="absolute top-1/2 right-3 hidden size-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur pointer-fine:grid"
            >
              <ChevronRightIcon className="size-6" />
            </button>
          )}
        </>
      )}
      <button
        onClick={onClose}
        aria-label="Chiudi"
        className="absolute top-[calc(max(0.75rem,env(safe-area-inset-top))+var(--top-clear,0px))] right-3 grid size-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition-[transform,opacity] duration-300 ease-spring active:scale-90"
        style={drag ? { opacity: 1 - fade * 1.4 } : undefined}
      >
        <CloseIcon className="size-5" />
      </button>
    </div>,
    document.body,
  );
}
