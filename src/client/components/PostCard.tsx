import { useState } from "react";
import { Link } from "react-router";
import { formatFull } from "../../shared/aura";
import type { Post } from "../../shared/types";
import { useVote } from "../api/posts";
import { countdown, timeAgo, useNow } from "../lib/time";
import { AuraNumber } from "./AuraNumber";
import { Avatar } from "./Avatar";
import { ClockIcon, CommentIcon } from "./icons";
import { PendingVoters } from "./PendingVoters";
import { PostMedia } from "./PostMedia";
import { ReactionBar } from "./ReactionBar";
import { Button, Card, ErrorBox, cx } from "./ui";
import { VoteInput, type VoteParse } from "./VoteInput";

export function PostCard({ post, detail = false }: { post: Post; detail?: boolean }) {
  const now = useNow();
  const link = `/g/${post.groupId}/p/${post.id}`;
  const mustVote = post.canVote && post.myVote === null;
  const sameUser = post.author.id === post.target.id;

  return (
    <Card className={cx("overflow-hidden", mustVote && "ring-2 ring-gold-400/50")}>
      <div className="p-4">
        <header className="flex items-start gap-3">
          <Link to={`/g/${post.groupId}/m/${post.target.id}`} className="shrink-0">
            <Avatar user={post.target} size={44} />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] leading-snug">
              <Link to={`/g/${post.groupId}/m/${post.target.id}`} className="font-black">
                {post.target.displayName}
              </Link>
              {!sameUser && (
                <span className="text-ink-400">
                  {" "}
                  · proposto da <span className="font-semibold text-ink-300">{post.author.displayName}</span>
                </span>
              )}
              {sameUser && <span className="text-ink-400"> · su sé stesso</span>}
            </p>
            <p className="text-xs text-ink-400">{timeAgo(post.createdAt, now)}</p>
          </div>
          {mustVote && (
            <span className="shrink-0 animate-pulse rounded-full bg-gold-400 px-2 py-0.5 text-[11px] font-black text-ink-950">Devi ancora votare</span>
          )}
        </header>

        <Link to={link} className={cx("mt-3 block text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]", !detail && "line-clamp-6")}>
          {post.body}
        </Link>
        <PostMedia post={post} />
      </div>

      <div className="border-t border-white/5 bg-ink-850/50 px-4 py-3">
        {post.status === "open" ? <OpenState post={post} now={now} detail={detail} /> : <ClosedState post={post} />}
      </div>

      <div className="flex items-center gap-2 border-t border-white/5 px-3 py-2">
        <ReactionBar post={post} />
        {!detail && (
          <Link to={link} className="ml-auto flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-bold text-ink-300 hover:bg-ink-800">
            <CommentIcon className="size-4" /> {post.commentCount > 0 ? post.commentCount : "Commenta"}
          </Link>
        )}
      </div>
    </Card>
  );
}

function OpenState({ post, now, detail }: { post: Post; now: number; detail: boolean }) {
  const [editing, setEditing] = useState(false);
  const [showPending, setShowPending] = useState(detail);
  const pct = post.eligibleCount ? Math.round((post.votersCount / post.eligibleCount) * 100) : 0;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-1.5 font-semibold text-ink-300">
          <ClockIcon className="size-4 text-aura-400" />
          Chiude tra {countdown(post.closesAt - now)}
        </span>
        <button
          type="button"
          onClick={() => setShowPending((s) => !s)}
          aria-expanded={showPending}
          className="-mr-1 rounded-lg px-1 font-bold tabular-nums hover:bg-ink-800"
        >
          {post.votersCount}/{post.eligibleCount} <span className="font-normal text-ink-400">hanno votato</span>{" "}
          <span className="text-xs text-aura-400">{showPending ? "▴" : "▾"}</span>
        </button>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-ink-700" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Voti raccolti">
        <div className="h-full rounded-full bg-gradient-to-r from-aura-500 to-gold-400 transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>

      {showPending && <PendingVoters post={post} />}

      {post.canVote &&
        (post.myVote === null || editing ? (
          <VoteForm post={post} onDone={() => setEditing(false)} onCancel={post.myVote !== null ? () => setEditing(false) : undefined} />
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-ink-800 px-3 py-2">
            <span className="min-w-0 text-sm text-ink-300">
              Il tuo voto: <AuraNumber value={post.myVote!} signed colored className="text-sm" />
            </span>
            <button onClick={() => setEditing(true)} className="shrink-0 text-sm font-bold text-aura-400">
              Modifica
            </button>
          </div>
        ))}
      {!post.canVote && post.proposedValue !== null && (
        <p className="text-sm text-ink-300">
          La tua proposta: <AuraNumber value={post.proposedValue} signed colored className="text-sm" />
        </p>
      )}
      <p className="text-xs text-ink-400">I voti e la media restano segreti fino alla chiusura.</p>
    </div>
  );
}

function VoteForm({ post, onDone, onCancel }: { post: Post; onDone: () => void; onCancel?: () => void }) {
  const vote = useVote(post.id);
  const [parsed, setParsed] = useState<VoteParse>(() =>
    post.myVote ? { ok: true, value: post.myVote } : { ok: false, error: null },
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (parsed.ok) vote.mutate(parsed.value, { onSuccess: onDone });
      }}
    >
      <VoteInput initial={post.myVote} onChange={setParsed} />
      {vote.error && <ErrorBox error={vote.error} />}
      <div className="flex gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Annulla
          </Button>
        )}
        <Button type="submit" variant="gold" className="flex-1" disabled={!parsed.ok} loading={vote.isPending}>
          {post.myVote === null ? "Vota" : "Aggiorna voto"}
        </Button>
      </div>
    </form>
  );
}

function ClosedState({ post }: { post: Post }) {
  if (post.status === "invalid" || !post.result) {
    return (
      <div className="flex items-center gap-3">
        <span className="text-2xl">🫠</span>
        <div>
          <p className="font-black text-ink-300">Votazione non valida</p>
          <p className="text-xs text-ink-400">
            {post.votersCount < 2 ? `Solo ${post.votersCount} ${post.votersCount === 1 ? "voto" : "voti"}: ne servivano almeno 2.` : "Il membro non fa più parte del gruppo."} Nessuna aura assegnata.
          </p>
        </div>
      </div>
    );
  }
  const avg = BigInt(post.result.avg);
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-bold tracking-wider text-ink-400 uppercase">{avg >= 0n ? "Aura guadagnata" : "Aura persa"}</p>
        <AuraNumber
          value={post.result.avg}
          signed
          colored
          className={cx("text-4xl leading-tight drop-shadow-[0_0_18px_currentColor]", avg === 0n && "drop-shadow-none")}
        />
      </div>
      <div className="shrink-0 text-right text-xs text-ink-400">
        <p>media di {post.result.voters} voti</p>
        <p title={`min ${formatFull(post.result.min, true)} · max ${formatFull(post.result.max, true)}`}>
          min <AuraNumber value={post.result.min} signed className="text-xs text-ink-300" /> · max{" "}
          <AuraNumber value={post.result.max} signed className="text-xs text-ink-300" />
        </p>
      </div>
    </div>
  );
}
