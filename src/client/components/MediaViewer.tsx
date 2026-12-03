import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./icons";

/** Di quanto bisogna trascinare verso il basso perché la foto si chiuda (dalla 1.7.1). */
const CLOSE_DRAG = 90;

/**
 * Foto a tutto schermo. Si chiude con la X, toccando lo sfondo, con Esc o trascinandola verso il basso
 * (dalla 1.7.1): la foto segue il dito e lo sfondo schiarisce; sotto la soglia torna al suo posto.
 * Con due dita o con la pagina ingrandita il trascinamento non conta, così lo zoom resta libero.
 */
export function MediaViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [drag, setDrag] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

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
      setDragging(false);
      setDrag(0);
      return;
    }
    const dy = e.touches[0]!.clientY - start.current.y;
    const dx = e.touches[0]!.clientX - start.current.x;
    // conta solo un trascinamento verso il basso, più verticale che orizzontale
    if (!dragging && (dy < 8 || Math.abs(dx) > dy)) return;
    setDragging(true);
    setDrag(Math.max(0, dy));
  };
  const onTouchEnd = () => {
    const wasDrag = dragging;
    start.current = null;
    setDragging(false);
    if (wasDrag && drag > CLOSE_DRAG) onClose();
    else setDrag(0);
  };

  const fade = Math.min(drag / 400, 0.7);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      className="animate-fade-in fixed inset-0 z-50 flex touch-pinch-zoom items-center justify-center"
      style={{ backgroundColor: `rgb(0 0 0 / ${1 - fade})` }}
      onClick={onClose}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <img
        src={src}
        alt={alt}
        className={`max-h-full max-w-full touch-pinch-zoom object-contain select-none ${dragging ? "" : "transition-transform duration-300 ease-spring"}`}
        style={drag ? { transform: `translateY(${drag}px) scale(${1 - Math.min(drag / 1500, 0.2)})` } : undefined}
        draggable={false}
        onClick={(e) => e.stopPropagation()}
      />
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
