import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, type RefObject } from "react";
import { markMentionsSeen, markPostSeen, SEEN_AFTER_MS, setSystemNotificationCloser, wasPostSeen } from "../../common/notifications";

/** Nella webapp le notifiche di sistema le mostra il service worker: chiude quelle dei post già visti. */
setSystemNotificationCloser((tags) => {
  if (!("serviceWorker" in navigator)) return;
  void navigator.serviceWorker
    .getRegistration()
    .then(async (reg) => {
      if (!reg?.getNotifications) return;
      for (const tag of tags) for (const n of await reg.getNotifications({ tag })) n.close();
    })
    .catch(() => undefined);
});

export function useMarkPostSeen() {
  const qc = useQueryClient();
  return useCallback((postId: string) => markPostSeen(qc, postId), [qc]);
}

/** Aprendo la pagina di un post le menzioni e i «mi piace» ai tuoi commenti di quel post diventano letti. */
export function useMarkMentionsSeen(postId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (postId) markMentionsSeen(qc, postId);
  }, [postId, qc]);
}

/** Segna visto il post quando almeno metà della scheda (o metà dello schermo, se è più alta) resta visibile per 1 s. */
export function usePostSeenOnScreen(ref: RefObject<HTMLElement | null>, postId: string) {
  const markSeen = useMarkPostSeen();
  useEffect(() => {
    const el = ref.current;
    if (!el || wasPostSeen(postId) || typeof IntersectionObserver === "undefined") return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const needed = Math.min(entry.boundingClientRect.height, window.innerHeight) * 0.5;
        const visible = entry.isIntersecting && entry.intersectionRect.height >= needed;
        if (visible && !wait && document.visibilityState === "visible") {
          wait = setTimeout(() => {
            markSeen(postId);
            io.disconnect();
          }, SEEN_AFTER_MS);
        } else if (!visible && wait) {
          clearTimeout(wait);
          wait = undefined;
        }
      },
      { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
    );
    io.observe(el);
    return () => {
      clearTimeout(wait);
      io.disconnect();
    };
  }, [ref, postId, markSeen]);
}
