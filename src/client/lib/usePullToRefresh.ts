import { useCallback, useEffect, useRef, useState } from "react";
import { tickNow } from "./time";

/** Quanto deve scendere l'indicatore per aggiornare (px). */
export const PULL_THRESHOLD = 56;
/** Quanto segue il dito: 0,75 → basta trascinare circa 75px. */
const RESISTANCE = 0.75;
const MAX_PULL = 96;
/** La rotellina resta almeno questo tempo, così non compare e sparisce in un lampo. */
const MIN_SPIN_MS = 600;

/** Evento con cui il tocco su «Home» chiede di aggiornare il feed (lo ascolta la Home). */
export const HOME_REFRESH_EVENT = "aura:aggiorna-home";

/**
 * «Tira giù per aggiornare» per mobile: trascinando giù dalla cima della pagina chiama onRefresh.
 * Restituisce anche `refresh()`, per aggiornare con la stessa animazione da un pulsante.
 */
export function usePullToRefresh(onRefresh: () => Promise<unknown>) {
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<number | null>(null);
  const pullRef = useRef(0);
  const frame = useRef(0);
  const busy = useRef(false);
  const cb = useRef(onRefresh);
  useEffect(() => {
    cb.current = onRefresh;
  });

  const refresh = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setRefreshing(true);
    const minimum = new Promise((r) => setTimeout(r, MIN_SPIN_MS));
    void Promise.allSettled([cb.current(), minimum]).then(() => {
      // i post già visti non cambiano: senza questo il loro «tempo fa» resterebbe vecchio (dalla 2.20.1)
      tickNow();
      busy.current = false;
      setRefreshing(false);
    });
  }, []);

  useEffect(() => {
    // un aggiornamento per fotogramma al massimo: il trascinamento resta fluido
    const show = (v: number) => {
      pullRef.current = v;
      if (!frame.current)
        frame.current = requestAnimationFrame(() => {
          frame.current = 0;
          setPull(pullRef.current);
        });
    };
    const onStart = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 && !busy.current ? e.touches[0]!.clientY : null;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0]!.clientY - start.current;
      if (dy > 0 && pullRef.current === 0) setDragging(true);
      show(dy > 0 ? Math.min(MAX_PULL, dy * RESISTANCE) : 0);
    };
    const onEnd = () => {
      if (start.current === null) return;
      start.current = null;
      if (pullRef.current >= PULL_THRESHOLD) refresh();
      setDragging(false);
      show(0);
    };
    const onHomeTap = () => refresh();
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    window.addEventListener(HOME_REFRESH_EVENT, onHomeTap);
    return () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
      window.removeEventListener(HOME_REFRESH_EVENT, onHomeTap);
    };
  }, [refresh]);

  return { pull, dragging, refreshing, ready: pull >= PULL_THRESHOLD, refresh };
}
