import { useState } from "react";
import { Link } from "react-router";
import { formatFull } from "../../shared/aura";
import type { Post } from "../../shared/types";
import { useVote } from "../api/posts";
import { countdown, timeAgo, useNow } from "../lib/time";
import { AuraNumber } from "./AuraNumber";
import { Avatar } from "./Avatar";
import { ChevronDownIcon, ClockIcon, CommentIcon, VoteIcon } from "./icons";
import { PendingVoters } from "./PendingVoters";
import { PostMedia } from "./PostMedia";
import { ReactionBar } from "./ReactionBar";
import { useCurrentUser } from "../lib/currentUser";
import { Button, ErrorBox, cx } from "./ui";
import { VoteInput, type VoteParse } from "./VoteInput";

export const postLink = (post: Post) => `/p/${post.id}`;
export const profileLink = (userId: string) => `/u/${userId}`;
export const mustVote = (post: Post) => post.canVote && post.myVote === null;

/** Chi riguarda il post e chi l'ha proposto. */
export function PostHeader({ post, onDark = false }: { post: Post; onDark?: boolean }) {
  const now = useNow();
  const sameUser = post.author.id === post.target.id;
  return (
    <header className="flex items-center gap-3">
      <Link to={profileLink(post.target.id)} className="shrink-0">
        <Avatar user={post.target} size={52} />
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={profileLink(post.target.id)} className="block font-semibold break-words">
          {post.target.displayName}
        </Link>
        <p className={cx("text-sm", onDark ? "text-white/75" : "text-muted")}>
          {sameUser ? "su sé stesso" : <>da <Link to={profileLink(post.author.id)}>{post.author.displayName}</Link></>} · {timeAgo(post.createdAt, now)}
        </p>
      </div>
    </header>
  );
}

/** Barra dei voti raccolti (si apre a richiesta l'elenco di chi manca). */
export function VotesProgress({ post, defaultOpen = false }: { post: Post; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const pct = post.eligibleCount ? Math.round((post.votersCount / post.eligibleCount) * 100) : 0;
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2 rounded-xl px-2 text-left active:bg-fill"
      >
        <span className="flex-1 text-base">
          <b className="tabular-nums">
            {post.votersCount} su {post.eligibleCount}
          </b>{" "}
          <span className="text-muted">hanno votato</span>
        </span>
        <span className="text-sm font-semibold text-brand-ink">{open ? "Chiudi" : "Chi manca"}</span>
        <ChevronDownIcon className={cx("size-5 text-brand-ink transition-transform duration-300 ease-spring", open && "rotate-180")} />
      </button>
      <div
        className="mt-1 h-2.5 overflow-hidden rounded-full bg-brand-soft"
        role="meter"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Voti raccolti"
      >
        <div className="h-full origin-left animate-fill-in rounded-full bg-brand" style={{ width: `${pct}%` }} />
      </div>
      {open && (
        <div className="mt-3">
          <PendingVoters post={post} />
        </div>
      )}
    </div>
  );
}

/** Il proprio voto (con Modifica) oppure il modulo per votare. */
export function VoteArea({ post, primary = false }: { post: Post; primary?: boolean }) {
  const [editing, setEditing] = useState(false);
  const me = useCurrentUser();
  if (!post.canVote) {
    if (post.proposedValue !== null)
      return (
        <p className="text-base text-muted">
          La tua proposta: <AuraNumber value={post.proposedValue} signed colored className="text-base" />
          {post.target.id === me.id && " · su di te votano i tuoi amici"}
        </p>
      );
    if (post.target.id === me.id) return <p className="text-base text-muted">È su di te: votano i tuoi amici.</p>;
    return <p className="text-base text-muted">Puoi solo guardare: votano gli amici di {post.target.displayName.split(" ")[0]} che lo erano quando è nato il post.</p>;
  }
  if (post.myVote !== null && !editing) {
    return (
      <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl bg-fill px-4">
        <span className="min-w-0 text-base text-muted">
          Il tuo voto: <AuraNumber value={post.myVote} signed colored className="text-base" />
        </span>
        <button onClick={() => setEditing(true)} className="min-h-11 shrink-0 rounded-full px-2 text-[0.9375rem] font-semibold text-brand-ink">
          Modifica
        </button>
      </div>
    );
  }
  return <VoteForm post={post} primary={primary} onDone={() => setEditing(false)} onCancel={post.myVote !== null ? () => setEditing(false) : undefined} />;
}

function VoteForm({ post, primary, onDone, onCancel }: { post: Post; primary: boolean; onDone: () => void; onCancel?: () => void }) {
  const vote = useVote(post.id);
  const [parsed, setParsed] = useState<VoteParse>(() => (post.myVote ? { ok: true, value: post.myVote } : { ok: false, error: null }));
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
      <div className={cx("grid gap-2", onCancel ? "grid-cols-2" : "grid-cols-1")}>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Annulla
          </Button>
        )}
        <Button type="submit" variant={primary ? "primary" : "dark"} disabled={!parsed.ok} loading={vote.isPending}>
          {post.myVote === null ? "Vota" : "Aggiorna"}
        </Button>
      </div>
    </form>
  );
}

/** Risultato di una votazione chiusa (o non valida). */
export function ClosedSummary({ post }: { post: Post }) {
  if (post.status === "invalid" || !post.result) {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-fill p-3">
        <span className="text-[1.375rem]">🫠</span>
        <div className="min-w-0">
          <p className="font-semibold">Votazione non valida</p>
          <p className="text-sm text-muted">
            {post.votersCount === 1 ? "Un solo voto" : post.votersCount === 0 ? "Nessun voto" : `${post.votersCount} voti`}: ne servivano almeno 2. Nessuna aura assegnata.
          </p>
        </div>
      </div>
    );
  }
  const avg = BigInt(post.result.avg);
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div className="min-w-0">
        <p className="text-sm text-muted">{avg >= 0n ? "Aura guadagnata" : "Aura persa"}</p>
        <AuraNumber value={post.result.avg} signed colored className="text-[1.75rem] leading-tight tracking-[-0.025em]" />
      </div>
      <p className="text-sm text-muted tabular-nums" title={`min ${formatFull(post.result.min, true)} · max ${formatFull(post.result.max, true)}`}>
        media di {post.result.voters} voti
      </p>
    </div>
  );
}

/** Scheda del post nel feed: riquadro pieno, calmo. */
export function PostCard({ post }: { post: Post }) {
  const now = useNow();
  const link = postLink(post);
  const toVote = mustVote(post);

  return (
    <article className="rounded-2xl bg-card p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <PostHeader post={post} />
        </div>
        {toVote && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn-soft px-2.5 py-1 text-sm font-semibold text-warn-ink">
            <VoteIcon className="size-4" /> Tocca a te
          </span>
        )}
      </div>

      <Link to={link} className="mt-3 line-clamp-6 block text-base leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        {post.body}
      </Link>
      <PostMedia post={post} />

      <div className="mt-4 space-y-3">
        {post.status === "open" ? (
          <>
            <p className="flex items-center gap-1.5 text-sm text-muted">
              <ClockIcon className="size-4" /> Si chiude tra {countdown(post.closesAt - now)}
            </p>
            <VotesProgress post={post} />
            <VoteArea post={post} />
          </>
        ) : (
          <ClosedSummary post={post} />
        )}
      </div>

      <div className="mt-3 flex items-center gap-1 border-t border-line pt-3">
        <ReactionBar post={post} />
        <Link
          to={link}
          aria-label={post.commentCount > 0 ? `${post.commentCount} commenti` : "Commenta"}
          className="ml-auto inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[0.9375rem] font-semibold text-brand-ink active:bg-fill"
        >
          <CommentIcon className="size-5" />
          {post.commentCount > 0 && <span className="tabular-nums">{post.commentCount}</span>}
        </Link>
      </div>
    </article>
  );
}
