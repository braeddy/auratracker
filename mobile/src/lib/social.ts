import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Reaction } from "@shared/schemas";
import type { Comment, Post, ReactionCount } from "@shared/types";
import { del, get, post, put } from "./api";
import { POLL_MS, updatePostInCache } from "./feed";

/** Commenti e reazioni, come src/client/api/social.ts della webapp (stesse chiavi e stesse API). */
export const commentsKey = (postId: string) => ["post", postId, "comments"] as const;

export function useComments(postId: string) {
  return useQuery({
    queryKey: commentsKey(postId),
    queryFn: ({ signal }) => get<{ comments: Comment[] }>(`/posts/${postId}/comments`, signal).then((r) => r.comments),
    refetchInterval: POLL_MS,
  });
}

function bumpCommentCount(qc: QueryClient, postId: string, delta: number) {
  updatePostInCache(qc, postId, (x) => ({ ...x, commentCount: Math.max(0, x.commentCount + delta) }));
}

export function useAddComment(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => post<{ comment: Comment }>(`/posts/${postId}/comments`, { body }).then((r) => r.comment),
    onSuccess: (c) => {
      qc.setQueryData<Comment[]>(commentsKey(postId), (list) => [...(list ?? []), c]);
      bumpCommentCount(qc, postId, 1);
    },
  });
}

export function useDeleteComment(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => del(`/comments/${id}`).then(() => id),
    onSuccess: (id) => {
      qc.setQueryData<Comment[]>(commentsKey(postId), (list) => list?.filter((c) => c.id !== id));
      bumpCommentCount(qc, postId, -1);
    },
  });
}

/** Reazione con aggiornamento ottimistico: il numero cambia subito, poi arriva quello del server. */
export function useToggleReaction(p: Post) {
  const qc = useQueryClient();
  const apply = (reactions: ReactionCount[]) => updatePostInCache(qc, p.id, (x) => ({ ...x, reactions }));
  return useMutation({
    mutationFn: (emoji: Reaction) => put<{ reactions: ReactionCount[] }>(`/posts/${p.id}/reactions/${encodeURIComponent(emoji)}`).then((r) => r.reactions),
    onMutate: (emoji) => {
      const prev = p.reactions;
      const existing = prev.find((r) => r.emoji === emoji);
      let next: ReactionCount[];
      if (existing?.mine) next = prev.map((r) => (r.emoji === emoji ? { ...r, count: r.count - 1, mine: false } : r)).filter((r) => r.count > 0);
      else if (existing) next = prev.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r));
      else next = [...prev, { emoji, count: 1, mine: true }];
      apply(next);
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx && apply(ctx.prev),
    onSuccess: apply,
  });
}
