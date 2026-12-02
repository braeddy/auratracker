import { useState, type FormEvent } from "react";
import { LIMITS } from "../../shared/schemas";
import type { Post } from "../../shared/types";
import { useAddComment, useComments, useDeleteComment } from "../api/social";
import { useCurrentUser } from "../lib/currentUser";
import { timeAgo, useNow } from "../lib/time";
import { Avatar } from "./Avatar";
import { TrashIcon } from "./icons";
import { Button, Card, ErrorBox, Spinner } from "./ui";

export function Comments({ post, isAdmin }: { post: Post; isAdmin: boolean }) {
  const me = useCurrentUser();
  const comments = useComments(post.id);
  const add = useAddComment(post);
  const remove = useDeleteComment(post);
  const [text, setText] = useState("");
  const now = useNow();

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    add.mutate(body, { onSuccess: () => setText("") });
  }

  return (
    <Card className="p-4">
      <h2 className="mb-3 text-sm font-bold text-ink-300">Commenti {comments.data && comments.data.length > 0 && `(${comments.data.length})`}</h2>
      {comments.isPending && <Spinner className="text-aura-400" />}
      {comments.isError && <ErrorBox error={comments.error} />}
      {comments.data?.length === 0 && <p className="mb-3 text-sm text-ink-400">Nessun commento. Rompi il ghiaccio! 🧊</p>}
      <ul className="space-y-3">
        {comments.data?.map((c) => (
          <li key={c.id} className="animate-fade-in flex gap-2.5">
            <Avatar user={c.author} size={32} />
            <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-ink-800 px-3 py-2">
              <p className="text-xs">
                <span className="font-bold">{c.author.displayName}</span> <span className="text-ink-400">· {timeAgo(c.createdAt, now)}</span>
              </p>
              {/* Testo sempre renderizzato come testo: React fa l'escape. */}
              <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{c.body}</p>
            </div>
            {(c.author.id === me.id || isAdmin) && (
              <button
                aria-label="Elimina commento"
                className="self-start p-1.5 text-ink-400 hover:text-minus"
                onClick={() => confirm("Eliminare il commento?") && remove.mutate(c.id)}
              >
                <TrashIcon className="size-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={onSubmit} className="mt-4 flex items-end gap-2">
        <label className="sr-only" htmlFor="new-comment">
          Scrivi un commento
        </label>
        <textarea
          id="new-comment"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={LIMITS.commentMax}
          rows={1}
          placeholder="Scrivi un commento…"
          className="field-sizing-content max-h-32 min-h-11 flex-1 resize-none rounded-2xl bg-ink-850 px-4 py-2.5 ring-1 ring-ink-700 outline-none focus:ring-2 focus:ring-aura-500"
        />
        <Button type="submit" className="min-h-11 px-4" disabled={!text.trim()} loading={add.isPending}>
          Invia
        </Button>
      </form>
      {add.error && (
        <div className="mt-2">
          <ErrorBox error={add.error} />
        </div>
      )}
    </Card>
  );
}
