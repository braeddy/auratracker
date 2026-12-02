import { useState } from "react";
import { REACTIONS, type Reaction } from "../../shared/schemas";
import type { Post } from "../../shared/types";
import { useToggleReaction } from "../api/social";
import { cx } from "./ui";

export function ReactionBar({ post }: { post: Post }) {
  const toggle = useToggleReaction(post);
  const [bumping, setBumping] = useState<Reaction | null>(null);
  const counts = new Map(post.reactions.map((r) => [r.emoji, r]));

  return (
    <div className="no-scrollbar -my-1 -ml-1 flex min-w-0 gap-0.5 overflow-x-auto py-1 pl-1" role="group" aria-label="Reazioni">
      {REACTIONS.map((emoji) => {
        const r = counts.get(emoji);
        return (
          <button
            key={emoji}
            type="button"
            aria-pressed={!!r?.mine}
            aria-label={`Reazione ${emoji}${r ? `, ${r.count}` : ""}`}
            onClick={() => {
              setBumping(emoji);
              toggle.mutate(emoji);
            }}
            onAnimationEnd={() => setBumping(null)}
            className={cx(
              "inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[1.125rem] transition active:scale-90",
              r?.mine ? "bg-brand-soft ring-2 ring-brand" : r ? "bg-ink/[.07]" : "hover:bg-ink/[.05]",
            )}
          >
            <span className={cx("inline-block", bumping === emoji && "animate-bump")}>{emoji}</span>
            {r && <span className={cx("text-sm font-semibold tabular-nums", r.mine && "text-brand-ink")}>{r.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
