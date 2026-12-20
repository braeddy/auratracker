import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useLongPress } from "../lib/useLongPress";
import { Link } from "react-router";
import { mentionAtCaret, splitMentions } from "../../shared/mentions";
import { offenseError } from "../../shared/moderation";
import { LIMITS } from "../../shared/schemas";
import type { Comment, Post, UserPublic } from "../../shared/types";
import { useFriends } from "../../common/friends";
import { useAddComment, useComments, useDeleteComment, useToggleCommentLike } from "../../common/social";
import { useCurrentUser } from "../lib/currentUser";
import { timeAgo, useNow } from "../lib/time";
import { useToast } from "../lib/toast";
import { Avatar } from "./Avatar";
import { ArrowUpIcon, FlagIcon, HeartIcon, TrashIcon } from "./icons";
import { CommentLikesSheet } from "./CommentLikesSheet";
import { ReportSheet } from "./ReportSheet";
import { ErrorBox, Section, Spinner, cx, inputClass, noAutofill } from "./ui";
import { UserName } from "./Badges";

/** Testo del commento con le «@username» toccabili, se la persona esiste (dalla 2.18.0). Sempre testo: niente HTML. */
function CommentBody({ comment }: { comment: Comment }) {
  const byName = new Map((comment.mentions ?? []).map((u) => [u.username.toLowerCase(), u]));
  if (byName.size === 0) return <>{comment.body}</>;
  return (
    <>
      {splitMentions(comment.body).map((part, i) => {
        const user = "mention" in part ? byName.get(part.mention) : undefined;
        return user ? (
          <Link key={i} to={`/u/${user.id}`} className="font-semibold text-brand-ink" aria-label={`${part.text}, ${user.displayName}`}>
            {part.text}
          </Link>
        ) : (
          <span key={i}>{part.text}</span>
        );
      })}
    </>
  );
}

/** Chi si può citare: le persone del post, l'autore, chi ha commentato e i tuoi amici (tranne te). */
function useMentionCandidates(post: Post, comments: Comment[] | undefined, meId: string): UserPublic[] {
  const friends = useFriends();
  return useMemo(() => {
    const all = new Map<string, UserPublic>();
    const add = (u: UserPublic | null | undefined) => {
      if (u && u.id !== meId && !all.has(u.id)) all.set(u.id, u);
    };
    (post.people ?? [post.target]).forEach(add);
    add(post.author);
    comments?.forEach((c) => add(c.author));
    friends.data?.friends.forEach(add);
    return [...all.values()];
  }, [post, comments, friends.data, meId]);
}

/** Chi corrisponde a quello che si sta scrivendo dopo la «@»: username o una parola del nome che inizia così. */
function matchCandidates(all: UserPublic[], query: string): UserPublic[] {
  const q = query.toLowerCase();
  const starts = (u: UserPublic) => u.username.toLowerCase().startsWith(q);
  const nameStarts = (u: UserPublic) => u.displayName.toLowerCase().split(/\s+/).some((w) => w.startsWith(q));
  return all.filter((u) => !q || starts(u) || nameStarts(u)).sort((a, b) => Number(starts(b)) - Number(starts(a))).slice(0, 5);
}

/** Il cuore di un commento: tocco = «mi piace», pressione lunga = chi l'ha messo (dalla 2.30.0). */
function LikeButton({ comment: c, onToggle, onShowLikes }: { comment: Comment; onToggle: () => void; onShowLikes: () => void }) {
  const press = useLongPress(onShowLikes, onToggle);
  return (
    <button
      type="button"
      aria-pressed={!!c.liked}
      aria-label={`Mi piace${c.likes ? `, ${c.likes}` : ""}. Tieni premuto per vedere a chi piace`}
      {...press.handlers}
      style={{ WebkitTouchCallout: "none" }}
      className={cx("-mt-1 flex w-9 shrink-0 flex-col items-center pt-2 transition select-none active:scale-90", c.liked ? "text-brand-ink" : "text-muted/70")}
    >
      <HeartIcon className="size-[1.125rem]" fill={c.liked ? "currentColor" : "none"} />
      <span className="h-4 text-xs font-semibold tabular-nums">{c.likes || ""}</span>
    </button>
  );
}

/** canModerate: chi ha scritto il post può togliere anche i commenti degli altri. */
export function Comments({ post, canModerate }: { post: Post; canModerate: boolean }) {
  const me = useCurrentUser();
  const comments = useComments(post.id);
  const add = useAddComment(post.id);
  const remove = useDeleteComment(post.id);
  const like = useToggleCommentLike(post.id);
  const toast = useToast();
  const [text, setText] = useState("");
  const offense = offenseError(text, "Il commento");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  // commento da segnalare (dalla 2.16.0)
  const [reporting, setReporting] = useState<{ id: string; name: string } | null>(null);
  const [likesOf, setLikesOf] = useState<string | null>(null);
  const now = useNow();

  // «@» mentre si scrive: suggerimenti sopra il campo (dalla 2.18.0)
  const input = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [closedAt, setClosedAt] = useState<number | null>(null);
  const candidates = useMentionCandidates(post, comments.data, me.id);
  const typing = mentionAtCaret(text, caret);
  const suggestions = typing && typing.start !== closedAt ? matchCandidates(candidates, typing.query) : [];

  function pick(u: UserPublic) {
    if (!typing) return;
    const before = text.slice(0, typing.start);
    const after = text.slice(caret).replace(/^[a-zA-Z0-9_.]*/, "");
    const insert = `@${u.username} `;
    const next = (before + insert + after.replace(/^ /, "")).slice(0, LIMITS.commentMax);
    setText(next);
    const pos = Math.min(before.length + insert.length, next.length);
    setCaret(pos);
    setActive(0);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(pos, pos);
    });
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (suggestions.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a + (e.key === "ArrowDown" ? 1 : suggestions.length - 1)) % suggestions.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      pick(suggestions[Math.min(active, suggestions.length - 1)]!);
    } else if (e.key === "Escape") {
      setClosedAt(typing?.start ?? null);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    add.mutate(body, {
      onSuccess: () => {
        setText("");
        setCaret(0);
      },
    });
  }

  /** Niente conferma: il commento sparisce subito e per qualche secondo si può annullare. */
  function onDelete(id: string) {
    setHidden((h) => new Set(h).add(id));
    const restore = () =>
      setHidden((h) => {
        const n = new Set(h);
        n.delete(id);
        return n;
      });
    toast({
      message: "Commento eliminato",
      actionLabel: "Annulla",
      onAction: restore,
      onExpire: () => remove.mutate(id, { onError: restore }),
    });
  }

  const list = comments.data?.filter((c) => !hidden.has(c.id));

  return (
    <Section title={list && list.length > 0 ? `Commenti · ${list.length}` : "Commenti"}>
      {likesOf && <CommentLikesSheet commentId={likesOf} onClose={() => setLikesOf(null)} />}
      {reporting && <ReportSheet kind="comment" targetId={reporting.id} name={reporting.name} onClose={() => setReporting(null)} />}
      <div className="rounded-2xl bg-card p-4">
        {comments.isPending && <Spinner className="text-brand-ink" />}
        {comments.isError && <ErrorBox error={comments.error} onRetry={() => void comments.refetch()} />}
        {list?.length === 0 && <p className="pb-3 text-base text-muted">Ancora nessun commento. Scrivi il primo! 🧊</p>}
        {list && list.length > 0 && (
          <ul className="mb-4 space-y-3">
            {list.map((c) => (
              <li key={c.id} className="animate-fade-in flex gap-3">
                <Avatar user={c.author} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="font-semibold"><UserName user={c.author} /></span> <span className="text-muted">· {timeAgo(c.createdAt, now)}</span>
                  </p>
                  {/* Testo sempre come testo: React fa l'escape. */}
                  <p className="text-base leading-snug whitespace-pre-wrap [overflow-wrap:anywhere]">
                    <CommentBody comment={c} />
                  </p>
                </div>
                {/* «mi piace» (dalla 2.21.0): con un worker vecchio i campi mancano e il cuore non c'è */}
                {c.likes !== undefined && <LikeButton comment={c} onToggle={() => like.mutate(c)} onShowLikes={() => setLikesOf(c.id)} />}
                {(c.author.id === me.id || canModerate) && (
                  <button aria-label="Elimina commento" className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-fill" onClick={() => onDelete(c.id)}>
                    <TrashIcon className="size-5" />
                  </button>
                )}
                {c.author.id !== me.id && !canModerate && (
                  <button
                    aria-label={`Segnala il commento di ${c.author.displayName}`}
                    className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted/70 hover:bg-fill"
                    onClick={() => setReporting({ id: c.id, name: c.author.displayName })}
                  >
                    <FlagIcon className="size-[1.125rem]" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {suggestions.length > 0 && (
          <ul id="mention-suggestions" role="listbox" aria-label="Persone da citare" className="mb-2 overflow-hidden rounded-2xl bg-fill/70">
            {suggestions.map((u, i) => (
              <li key={u.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  // il mousedown non deve togliere il fuoco al campo
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(u)}
                  className={cx("flex min-h-12 w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-fill", i === active && "bg-fill")}
                >
                  <Avatar user={u} size={32} />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-semibold"><UserName user={u} /></span> <span className="text-muted">@{u.username}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={onSubmit} autoComplete="off" className="flex items-end gap-2">
          <label className="sr-only" htmlFor="new-comment">
            Scrivi un commento
          </label>
          <textarea
            id="new-comment"
            {...noAutofill}
            ref={input}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setCaret(e.target.selectionStart ?? e.target.value.length);
              setClosedAt(null);
              setActive(0);
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
            onKeyDown={onKeyDown}
            onBlur={() => setTimeout(() => setClosedAt(mentionAtCaret(input.current?.value ?? "", input.current?.selectionStart ?? 0)?.start ?? null), 150)}
            onFocus={() => setClosedAt(null)}
            aria-autocomplete="list"
            aria-controls={suggestions.length > 0 ? "mention-suggestions" : undefined}
            maxLength={LIMITS.commentMax}
            rows={1}
            placeholder="Scrivi un commento… (@ per citare)"
            className={cx(inputClass, "field-sizing-content block h-auto max-h-32 min-h-12 flex-1 resize-none rounded-3xl py-2.5")}
          />
          <button
            type="submit"
            aria-label="Invia commento"
            disabled={!text.trim() || !!offense || add.isPending}
            className="glass-tint grid size-12 shrink-0 place-items-center rounded-full transition-transform duration-300 ease-spring active:scale-90 disabled:opacity-50"
          >
            {add.isPending ? <Spinner className="size-5" /> : <ArrowUpIcon className="size-5" strokeWidth={2.6} />}
          </button>
        </form>
        {offense && <p className="mt-1.5 px-1 text-sm font-semibold text-bad-ink">{offense}</p>}
        {add.error && (
          <div className="mt-3">
            <ErrorBox error={add.error} />
          </div>
        )}
      </div>
    </Section>
  );
}
