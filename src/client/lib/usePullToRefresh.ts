import { useEffect, useRef, useState } from "react";

/** Quanto deve scendere l'indicatore per aggiornare (px). */
const THRESHOLD = 56;
/** Quanto segue il dito: 0,75 → basta trascinare circa 75px. */
const RESISTANCE = 0.75;

/** Pull-to-refresh per mobile: trascinando giù dalla cima della pagina chiama onRefresh. */
export function usePullToRefresh(onRefresh: () => Promise<unknown>) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<number | null>(null);
  const cb = useRef(onRefresh);
  useEffect(() => {
    cb.current = onRefresh;
  });

  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 ? e.touches[0]!.clientY : null;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0]!.clientY - start.current;
      setPull(dy > 0 ? Math.min(96, dy * RESISTANCE) : 0);
    };
    const onEnd = () => {
      if (start.current === null) return;
      start.current = null;
      setPull((p) => {
        if (p >= THRESHOLD) {
          setRefreshing(true);
          void cb.current().finally(() => setRefreshing(false));
        }
        return 0;
      });
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };
  }, []);

  return { pull, refreshing, ready: pull >= THRESHOLD };
}
