import { useState } from "react";
import { REACTIONS, type Reaction } from "../../shared/schemas";
import type { Post } from "../../shared/types";
import { useToggleReaction } from "../api/social";
import { cx } from "./ui";

export function ReactionBar({ post }: { post: Post }) {
  const toggle = useToggleReaction(post);
  const [popping, setPopping] = useState<Reaction | null>(null);
  const counts = new Map(post.reactions.map((r) => [r.emoji, r]));

  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label="Reazioni">
      {REACTIONS.map((emoji) => {
        const r = counts.get(emoji);
        return (
          <button
            key={emoji}
            type="button"
            aria-pressed={!!r?.mine}
            aria-label={`Reazione ${emoji}${r ? `, ${r.count}` : ""}`}
            onClick={() => {
              setPopping(emoji);
              toggle.mutate(emoji);
            }}
            onAnimationEnd={() => setPopping(null)}
            className={cx(
              "flex h-8 items-center gap-1 rounded-full px-2 text-sm transition active:scale-90",
              r?.mine ? "bg-aura-500/20 ring-1 ring-aura-400/60" : r ? "bg-ink-800" : "opacity-60 grayscale-[40%] hover:opacity-100",
            )}
          >
            <span className={cx("inline-block", popping === emoji && "animate-pop")}>{emoji}</span>
            {r && <span className="text-xs font-bold tabular-nums">{r.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
