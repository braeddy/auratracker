import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Comment, CommentLikes, Post, ReactionCount } from "@shared/types";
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
    // dalla 0.17.0 anche un'emoji scelta dal pannello, non solo le cinque fisse
    mutationFn: (emoji: string) => put<{ reactions: ReactionCount[] }>(`/posts/${p.id}/reactions/${encodeURIComponent(emoji)}`).then((r) => r.reactions),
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
    onSuccess: (reactions) => {
      apply(reactions);
      // «Chi ha dato aura» mostra anche le reazioni di ciascuno (dalla 0.17.0)
      void qc.invalidateQueries({ queryKey: ["post", p.id, "votes"] });
    },
  });
}

/** Chi ha messo «mi piace» a un commento (dalla 0.26.0, come la webapp 2.30.0). */
export function useCommentLikes(commentId: string | null) {
  return useQuery({
    queryKey: ["comment", commentId, "likes"],
    queryFn: ({ signal }) => get<CommentLikes>(`/comments/${commentId}/likes`, signal).then((r) => r.users),
    enabled: commentId !== null,
  });
}

/** «Mi piace» a un commento (dalla 0.17.0), con aggiornamento ottimistico. */
export function useToggleCommentLike(postId: string) {
  const qc = useQueryClient();
  const set = (id: string, likes: number, liked: boolean) =>
    qc.setQueryData<Comment[]>(commentsKey(postId), (list) => list?.map((c) => (c.id === id ? { ...c, likes, liked } : c)));
  return useMutation({
    mutationFn: (c: Comment) => put<{ likes: number; liked: boolean }>(`/comments/${c.id}/like`),
    onMutate: (c) => {
      const likes = c.likes ?? 0;
      set(c.id, c.liked ? Math.max(0, likes - 1) : likes + 1, !c.liked);
      return { likes, liked: !!c.liked };
    },
    onError: (_e, c, ctx) => ctx && set(c.id, ctx.likes, ctx.liked),
    onSuccess: (r, c) => set(c.id, r.likes, r.liked),
  });
}
