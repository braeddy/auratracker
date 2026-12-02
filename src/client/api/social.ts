import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Reaction } from "../../shared/schemas";
import type { Comment, Post, ReactionCount } from "../../shared/types";
import { del, get, post, put } from "./client";
import { updatePostInCache } from "./posts";

export const commentKeys = { list: (postId: string) => ["post", postId, "comments"] as const };

export function useComments(postId: string) {
  return useQuery({
    queryKey: commentKeys.list(postId),
    queryFn: ({ signal }) => get<{ comments: Comment[] }>(`/posts/${postId}/comments`, signal).then((r) => r.comments),
    refetchInterval: 25_000,
  });
}

function bumpCommentCount(qc: ReturnType<typeof useQueryClient>, p: Post, delta: number) {
  updatePostInCache(qc, p.id, (x) => ({ ...x, commentCount: Math.max(0, x.commentCount + delta) }));
}

export function useAddComment(p: Post) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => post<{ comment: Comment }>(`/posts/${p.id}/comments`, { body }).then((r) => r.comment),
    onSuccess: (c) => {
      qc.setQueryData<Comment[]>(commentKeys.list(p.id), (list) => [...(list ?? []), c]);
      bumpCommentCount(qc, p, 1);
    },
  });
}

export function useDeleteComment(p: Post) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => del(`/comments/${id}`).then(() => id),
    onSuccess: (id) => {
      qc.setQueryData<Comment[]>(commentKeys.list(p.id), (list) => list?.filter((c) => c.id !== id));
      bumpCommentCount(qc, p, -1);
    },
  });
}

function applyReactions(qc: ReturnType<typeof useQueryClient>, p: Post, reactions: ReactionCount[]) {
  updatePostInCache(qc, p.id, (x) => ({ ...x, reactions }));
}

/** Reazione con aggiornamento ottimistico (l'interfaccia risponde subito). */
export function useToggleReaction(p: Post) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (emoji: Reaction) => put<{ reactions: ReactionCount[] }>(`/posts/${p.id}/reactions/${encodeURIComponent(emoji)}`).then((r) => r.reactions),
    onMutate: (emoji) => {
      const prev = p.reactions;
      const existing = prev.find((r) => r.emoji === emoji);
      let next: ReactionCount[];
      if (existing?.mine) next = prev.map((r) => (r.emoji === emoji ? { ...r, count: r.count - 1, mine: false } : r)).filter((r) => r.count > 0);
      else if (existing) next = prev.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r));
      else next = [...prev, { emoji, count: 1, mine: true }];
      applyReactions(qc, p, next);
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx && applyReactions(qc, p, ctx.prev),
    onSuccess: (reactions) => applyReactions(qc, p, reactions),
  });
}
