import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { REACTIONS_PER_USER_MAX } from "../../shared/emoji";
import { REACTIONS } from "../../shared/schemas";
import type { Post } from "../../shared/types";
import { useToggleReaction } from "../../common/social";
import { useToast } from "../lib/toast";
import { EmojiPicker } from "./EmojiPicker";
import { SmilePlusIcon } from "./icons";
import { cx } from "./ui";

/**
 * Le cinque reazioni fisse, poi quelle con un'emoji a scelta già messe da qualcuno, poi il «+» che apre
 * il pannello delle emoji (dalla 2.21.0). Le reazioni scorrono, il «+» resta fermo dopo una lineetta.
 * L'anello delle tue reazioni è disegnato dentro il bottone (`ring-inset`): un anello esterno veniva
 * tagliato dai bordi della parte che scorre. Dove ci sono altre reazioni da scorrere il bordo sfuma.
 * `wrap` (pagina del post, dove c'è spazio in altezza): niente scorrimento, le reazioni vanno a capo.
 */
export function ReactionBar({ post, wrap = false }: { post: Post; wrap?: boolean }) {
  const toggle = useToggleReaction(post);
  const toast = useToast();
  const [bumping, setBumping] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const counts = new Map(post.reactions.map((r) => [r.emoji, r]));
  const fixed = new Set<string>(REACTIONS);
  const shown = [...REACTIONS, ...post.reactions.map((r) => r.emoji).filter((e) => !fixed.has(e))];
  const mine = new Set(post.reactions.filter((r) => r.mine).map((r) => r.emoji));
  const [scrollRef, onScroll, fadeStyle] = useScrollFade(shown.length);

  function react(emoji: string) {
    if (!mine.has(emoji) && mine.size >= REACTIONS_PER_USER_MAX) {
      toast({ message: `Al massimo ${REACTIONS_PER_USER_MAX} reazioni diverse per post.` });
      return;
    }
    setBumping(emoji);
    toggle.mutate(emoji);
  }

  return (
    <div className={cx("flex min-w-0 items-center gap-1", wrap && "flex-wrap")} role="group" aria-label="Reazioni">
      <div
        ref={wrap ? undefined : scrollRef}
        onScroll={wrap ? undefined : onScroll}
        style={wrap ? undefined : fadeStyle}
        className={cx("flex min-w-0 gap-1", wrap ? "contents" : "no-scrollbar overflow-x-auto")}
      >
        {shown.map((emoji) => {
          const r = counts.get(emoji);
          return (
            <button
              key={emoji}
              type="button"
              aria-pressed={!!r?.mine}
              aria-label={`Reazione ${emoji}${r ? `, ${r.count}` : ""}`}
              onClick={() => react(emoji)}
              onAnimationEnd={() => setBumping(null)}
              className={cx(
                "inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full text-[1.125rem] transition active:scale-90",
                r ? "px-3" : "px-2",
                r?.mine ? "bg-brand-soft ring-2 ring-brand ring-inset" : r ? "bg-ink/[.07]" : "hover:bg-ink/[.05]",
              )}
            >
              <span className={cx("inline-block", bumping === emoji && "animate-bump")}>{emoji}</span>
              {r && <span className={cx("text-sm font-semibold tabular-nums", r.mine && "text-brand-ink")}>{r.count}</span>}
            </button>
          );
        })}
      </div>
      {!wrap && <span aria-hidden className="h-6 w-px shrink-0 bg-line" />}
      <button
        type="button"
        aria-label="Reagisci con un'altra emoji"
        onClick={() => setPicking(true)}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-ink/[.07] text-muted transition hover:bg-ink/10 active:scale-90"
      >
        <SmilePlusIcon className="size-[1.375rem]" />
      </button>
      {picking && (
        <EmojiPicker
          selected={mine}
          onClose={() => setPicking(false)}
          onPick={(emoji) => {
            setPicking(false);
            // dal pannello si aggiunge soltanto: una reazione già tua resta
            if (!mine.has(emoji)) react(emoji);
          }}
        />
      )}
    </div>
  );
}

/** Sfuma il bordo della parte che scorre solo dal lato dove c'è altro da vedere. */
function useScrollFade(itemCount: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setEdges((e) => (e.left === left && e.right === right ? e : { left, right }));
  }, []);
  useEffect(() => {
    update();
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update, itemCount]);
  const mask =
    edges.left || edges.right
      ? `linear-gradient(to right, ${edges.left ? "transparent, #000 1.5rem" : "#000"}, ${edges.right ? "#000 calc(100% - 1.5rem), transparent" : "#000"})`
      : undefined;
  const style: CSSProperties | undefined = mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined;
  return [ref, update, style] as const;
}
