import { useEffect } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./icons";

/** Foto a tutto schermo. Si chiude con la X, toccando lo sfondo o con Esc. */
export function MediaViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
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

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={alt} className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black" onClick={onClose}>
      <img src={src} alt={alt} className="max-h-full max-w-full touch-pinch-zoom object-contain select-none" onClick={(e) => e.stopPropagation()} />
      <button
        onClick={onClose}
        aria-label="Chiudi"
        className="absolute top-[calc(max(0.75rem,env(safe-area-inset-top))+var(--top-clear,0px))] right-3 grid size-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition-transform duration-300 ease-spring active:scale-90"
      >
        <CloseIcon className="size-5" />
      </button>
    </div>,
    document.body,
  );
}
