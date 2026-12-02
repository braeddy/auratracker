import type { ReactNode } from "react";
import type { Post } from "../../shared/types";
import { countdown, timeAgo, useNow } from "../lib/time";
import { Avatar } from "./Avatar";
import { ChevronRightIcon, ClockIcon } from "./icons";
import { ClosedSummary, mustVote, PostCard } from "./PostCard";
import { PostMedia } from "./PostMedia";

/**
 * Post su un amico nella Home.
 * Se fai parte del gruppo è la scheda normale (puoi votare, reagire, commentare);
 * altrimenti è in sola lettura: testo, foto o video e aura assegnata.
 */
export function FriendPostCard({ post, group }: { post: Post; group?: { name: string; emoji: string } }) {
  const now = useNow();
  const where = group ? `${group.emoji} ${group.name}` : "un altro gruppo";

  if (post.inMyGroup) {
    return (
      <div>
        <p className="mb-1.5 px-1 text-sm text-muted">
          in <span className="font-semibold text-ink">{where}</span>
          {mustVote(post) && " · tocca a te votare"}
        </p>
        <PostCard post={post} />
      </div>
    );
  }

  return (
    <article className="rounded-2xl bg-card p-4" aria-label={`Post su ${post.target.displayName} in ${where}`}>
      <header className="flex items-center gap-3">
        <Avatar user={post.target} size={52} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">{post.target.displayName}</p>
          <p className="text-sm text-muted">
            in {where} · {timeAgo(post.createdAt, now)}
          </p>
        </div>
      </header>
      <p className="mt-3 text-base leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{post.body}</p>
      <PostMedia post={post} />
      <div className="mt-4">
        {post.status === "open" ? (
          <p className="flex items-center gap-1.5 rounded-xl bg-fill px-3 py-3 text-base text-muted">
            <ClockIcon className="size-5 shrink-0" />
            <span>
              Votazione in corso: si chiude tra {countdown(post.closesAt - now)} ·{" "}
              <span className="tabular-nums">
                {post.votersCount} su {post.eligibleCount}
              </span>{" "}
              hanno votato
            </span>
          </p>
        ) : (
          <ClosedSummary post={post} />
        )}
      </div>
      {post.reactions.length > 0 && (
        <p className="mt-3 border-t border-line pt-3 text-base" aria-label="Reazioni">
          {post.reactions.map((r) => (
            <span key={r.emoji} className="mr-3 tabular-nums">
              {r.emoji} <span className="text-sm font-semibold text-muted">{r.count}</span>
            </span>
          ))}
        </p>
      )}
      <p className="mt-3 text-sm text-muted">Non fai parte di questo gruppo: puoi solo guardare.</p>
    </article>
  );
}

/** Riga di un amico con la sua foto profilo. */
export function FriendRow({ user, action }: { user: Post["target"]; action?: ReactNode }) {
  return (
    <div className="flex min-h-16 items-center gap-3 px-4 py-3">
      <Avatar user={user} size={48} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{user.displayName}</span>
        <span className="block text-sm text-muted">@{user.username}</span>
      </span>
      {action ?? <ChevronRightIcon className="size-5 shrink-0 text-muted" />}
    </div>
  );
}

