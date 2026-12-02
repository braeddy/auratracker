import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router";

interface Toast {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Eseguita alla scadenza se l'utente non ha toccato «Annulla». */
  onExpire?: () => void;
}

const ToastContext = createContext<(t: Omit<Toast, "id"> & { duration?: number }) => void>(() => {});

/** Avviso in basso (vetro) con «Annulla»: al posto delle conferme per le azioni rapide. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = useRef<Toast | null>(null);
  const location = useLocation();

  const finish = useCallback((runExpire: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    const t = current.current;
    current.current = null;
    setToast(null);
    if (runExpire) t?.onExpire?.();
  }, []);

  const show = useCallback(
    ({ duration = 5000, ...t }: Omit<Toast, "id"> & { duration?: number }) => {
      finish(true); // un avviso nuovo conclude quello di prima
      const next = { ...t, id: Date.now() };
      current.current = next;
      setToast(next);
      timer.current = setTimeout(() => finish(true), duration);
    },
    [finish],
  );

  // Cambiando pagina l'avviso sparisce (e l'azione rimandata viene eseguita).
  useEffect(() => {
    if (current.current) finish(true);
  }, [location.pathname, finish]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div
          key={toast.id}
          role="status"
          className="glass-strong fixed inset-x-4 bottom-[calc(64px+var(--tabbar-bottom)+.75rem)] z-40 mx-auto flex max-w-md animate-pop-in items-center gap-3 rounded-full py-1.5 pr-1.5 pl-5 text-base lg:bottom-6"
        >
          <span className="min-w-0 flex-1">{toast.message}</span>
          {toast.actionLabel && (
            <button
              onClick={() => {
                toast.onAction?.();
                finish(false);
              }}
              className="min-h-11 shrink-0 rounded-full px-4 font-bold text-brand-ink active:bg-ink/[.07]"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
