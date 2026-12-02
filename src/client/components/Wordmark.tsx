/** Il nome scritto: tutto minuscolo, peso massimo, stretto, con il punto del colore primario. */
export function Wordmark({ name = "auratracker", className = "" }: { name?: string; className?: string }) {
  return (
    <span className={`font-black leading-none tracking-[-0.06em] ${className}`}>
      {name}
      <span className="text-brand-ink">.</span>
    </span>
  );
}
