import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./icons";

/** Foglio che sale dal basso (dalla 2.30.0): titolo, «Chiudi», Esc e tocco fuori per chiudere. */
export function BottomSheet({ title, label, onClose, children }: { title: ReactNode; label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={label} className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="pb-safe max-h-[80dvh] w-full max-w-md animate-pop-in overflow-y-auto rounded-t-3xl bg-canvas p-5 sm:rounded-3xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="text-[1.375rem] leading-tight font-extrabold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Chiudi" className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-fill">
            <CloseIcon className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
