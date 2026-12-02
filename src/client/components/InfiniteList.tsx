import { useEffect, useRef } from "react";
import { Spinner } from "./ui";

/** Sentinella per lo scroll infinito: carica la pagina successiva quando entra nello schermo. */
export function LoadMore({ hasMore, loading, onLoad }: { hasMore: boolean; loading: boolean; onLoad: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onLoad);
  useEffect(() => {
    cb.current = onLoad;
  });
  useEffect(() => {
    if (!hasMore || !ref.current) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && cb.current(), { rootMargin: "400px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [hasMore]);
  if (!hasMore) return null;
  return (
    <div ref={ref} className="grid place-items-center py-6 text-brand-ink">
      {loading && <Spinner />}
    </div>
  );
}
