import { useState, type FormEvent } from "react";
import { LIMITS } from "../../shared/schemas";
import type { Post } from "../../shared/types";
import { useAddComment, useComments, useDeleteComment } from "../api/social";
import { useCurrentUser } from "../lib/currentUser";
import { timeAgo, useNow } from "../lib/time";
import { useToast } from "../lib/toast";
import { Avatar } from "./Avatar";
import { ArrowUpIcon, FlagIcon, TrashIcon } from "./icons";
import { ReportSheet } from "./ReportSheet";
import { ErrorBox, Section, Spinner, cx, inputClass, noAutofill } from "./ui";

/** canModerate: chi ha scritto il post può togliere anche i commenti degli altri. */
export function Comments({ post, canModerate }: { post: Post; canModerate: boolean }) {
  const me = useCurrentUser();
  const comments = useComments(post.id);
  const add = useAddComment(post);
  const remove = useDeleteComment(post);
  const toast = useToast();
  const [text, setText] = useState("");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  // commento da segnalare (dalla 2.16.0)
  const [reporting, setReporting] = useState<{ id: string; name: string } | null>(null);
  const now = useNow();

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    add.mutate(body, { onSuccess: () => setText("") });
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
                    <span className="font-semibold">{c.author.displayName}</span> <span className="text-muted">· {timeAgo(c.createdAt, now)}</span>
                  </p>
                  {/* Testo sempre come testo: React fa l'escape. */}
                  <p className="text-base leading-snug whitespace-pre-wrap [overflow-wrap:anywhere]">{c.body}</p>
                </div>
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
        <form onSubmit={onSubmit} autoComplete="off" className="flex items-end gap-2">
          <label className="sr-only" htmlFor="new-comment">
            Scrivi un commento
          </label>
          <textarea
            id="new-comment"
            {...noAutofill}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={LIMITS.commentMax}
            rows={1}
            placeholder="Scrivi un commento…"
            className={cx(inputClass, "field-sizing-content block h-auto max-h-32 min-h-12 flex-1 resize-none rounded-3xl py-2.5")}
          />
          <button
            type="submit"
            aria-label="Invia commento"
            disabled={!text.trim() || add.isPending}
            className="glass-tint grid size-12 shrink-0 place-items-center rounded-full transition-transform duration-300 ease-spring active:scale-90 disabled:opacity-50"
          >
            {add.isPending ? <Spinner className="size-5" /> : <ArrowUpIcon className="size-5" strokeWidth={2.6} />}
          </button>
        </form>
        {add.error && (
          <div className="mt-3">
            <ErrorBox error={add.error} />
          </div>
        )}
      </div>
    </Section>
  );
}
