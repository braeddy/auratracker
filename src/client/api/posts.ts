import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import type { CreatePostInput } from "../../shared/schemas";
import type { MeSummary, Page, Post, VoteEntry } from "../../shared/types";
import { del, get, patch, post, put } from "./client";

/**
 * Aggiornamento del feed con polling leggero (solo con la pagina visibile; tornando nell'app si aggiorna comunque).
 * 60 s dalla 2.22.0 (prima 25 s): ogni giro rilegge tutte le pagine già caricate e pesa sul piano gratis di D1.
 */
export const FEED_POLL_MS = 60_000;
/** Il post aperto (scheda e commenti) resta più vivo: lo si guarda mentre gli altri rispondono. */
export const POST_POLL_MS = 25_000;

export const postKeys = {
  /** Feed della Home (tutti) o dei post su una persona (profilo). */
  feed: (user?: string) => ["feed", user ?? "all"] as const,
  /** Post scritti da una persona (profilo, scheda «Fatti da te»). */
  written: (user: string) => ["feed", "author", user] as const,
  /** I tuoi post archiviati (dalla 2.19.0). */
  archived: ["feed", "archiviati"] as const,
  detail: (postId: string) => ["post", postId] as const,
  votes: (postId: string) => ["post", postId, "votes"] as const,
};

export const summaryKey = ["summary"] as const;

/** Feed: della Home, dei post su una persona (`user`) o di quelli scritti da lei (`by: "author"`). */
export function useFeed(user?: string, by: "about" | "author" = "about", enabled = true) {
  return useInfiniteQuery({
    queryKey: user && by === "author" ? postKeys.written(user) : postKeys.feed(user),
    enabled,
    queryFn: ({ pageParam, signal }) => {
      const qs = new URLSearchParams();
      if (pageParam) qs.set("cursor", pageParam);
      if (user) qs.set(by === "author" ? "author" : "user", user);
      return get<Page<Post>>(`/feed?${qs}`, signal);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: user ? false : FEED_POLL_MS,
  });
}

/** I tuoi post archiviati, che vedi solo tu (dalla 2.19.0). */
export function useArchivedPosts() {
  return useInfiniteQuery({
    queryKey: postKeys.archived,
    queryFn: ({ pageParam, signal }) => {
      const qs = new URLSearchParams({ archiviati: "1" });
      if (pageParam) qs.set("cursor", pageParam);
      return get<Page<Post>>(`/feed?${qs}`, signal);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** Archivia un tuo post o lo rimette nel profilo: l'aura resta com'è. */
export function useArchivePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, archived }: { postId: string; archived: boolean }) => put<{ post: Post }>(`/posts/${postId}/archivio`, { archived }).then((r) => r.post),
    onSuccess: (updated) => {
      qc.setQueryData(postKeys.detail(updated.id), updated);
      void qc.invalidateQueries({ queryKey: ["feed"] });
      void qc.invalidateQueries({ queryKey: ["profile"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

/** Cambia la descrizione di un tuo post (dalla 2.20.0): persone, foto e aura restano. */
export function useEditPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, body }: { postId: string; body: string }) => patch<{ post: Post }>(`/posts/${postId}`, { body }).then((r) => r.post),
    onSuccess: (updated) => upsertPostInCache(qc, updated),
  });
}

/**
 * Approvi o rifiuti le foto e i video di un post su di te (dalla 2.23.0). Quando hanno deciso tutti il post esce
 * (senza foto se c'è un no): cambiano feed, aura e notifiche.
 */
export function useMediaConsent() {
  const qc = useQueryClient();
  return useMutation({
    // keep (dalla 2.23.0): in un carosello, le posizioni delle foto da tenere; senza = tutte
    mutationFn: ({ postId, approve, keep }: { postId: string; approve: boolean; keep?: number[] }) =>
      post<{ post: Post }>(`/posts/${postId}/consenso`, keep ? { approve, keep } : { approve }).then((r) => r.post),
    onSuccess: (updated) => {
      upsertPostInCache(qc, updated);
      void qc.invalidateQueries({ queryKey: ["feed"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      invalidateAura(qc);
    },
  });
}

/** Togli foto e video da un post già uscito su di te (dalla 2.23.0): il post e l'aura restano. */
export function useRemoveMedia() {
  const qc = useQueryClient();
  return useMutation({
    // remove: le posizioni da togliere in un carosello; senza = tutte
    mutationFn: ({ postId, remove }: { postId: string; remove?: number[] }) =>
      del<{ post: Post }>(`/posts/${postId}/media`, remove ? { remove } : undefined).then((r) => r.post),
    onSuccess: (updated) => {
      upsertPostInCache(qc, updated);
      void qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}

/** La tua aura totale e quanti post recenti aspettano la tua aura. */
export function useMeSummary() {
  return useQuery({
    queryKey: summaryKey,
    queryFn: ({ signal }) => get<MeSummary>("/me/summary", signal),
    refetchInterval: FEED_POLL_MS,
  });
}

export function usePost(postId: string) {
  return useQuery({
    queryKey: postKeys.detail(postId),
    queryFn: ({ signal }) => get<{ post: Post }>(`/posts/${postId}`, signal).then((r) => r.post),
    refetchInterval: POST_POLL_MS,
  });
}

/** Chi ha dato quanta aura (per i post vecchi: chi ha votato cosa). */
export function useGivers(postId: string) {
  return useQuery({
    queryKey: postKeys.votes(postId),
    queryFn: ({ signal }) => get<{ votes: VoteEntry[] }>(`/posts/${postId}/aura`, signal).then((r) => r.votes),
  });
}

/** Applica una modifica a un post ovunque sia in cache (feed, profili, dettaglio). */
export function updatePostInCache(qc: QueryClient, postId: string, fn: (p: Post) => Post) {
  qc.setQueryData<Post>(postKeys.detail(postId), (x) => (x ? fn(x) : x));
  qc.setQueriesData<InfiniteData<Page<Post>>>({ queryKey: ["feed"] }, (data) =>
    data ? { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.map((x) => (x.id === postId ? fn(x) : x)) })) } : data,
  );
}

export function upsertPostInCache(qc: QueryClient, updated: Post) {
  updatePostInCache(qc, updated.id, () => updated);
}

/** Dopo una chiusura (o un'eliminazione) cambiano aura, classifiche e profili. */
function invalidateAura(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: summaryKey });
  void qc.invalidateQueries({ queryKey: ["leaderboard"] });
  void qc.invalidateQueries({ queryKey: ["profile"] });
}

export function useCreatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePostInput) => post<{ post: Post }>("/posts", input).then((r) => r.post),
    onSuccess: (p) => {
      qc.setQueryData(postKeys.detail(p.id), p);
      void qc.invalidateQueries({ queryKey: ["feed"] });
      void qc.invalidateQueries({ queryKey: summaryKey });
    },
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (postId: string) => del(`/posts/${postId}`).then(() => postId),
    onSuccess: (postId) => {
      qc.removeQueries({ queryKey: postKeys.detail(postId) });
      void qc.invalidateQueries({ queryKey: ["feed"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      invalidateAura(qc);
    },
  });
}

/** Dai, cambia (value) o togli (null) la tua aura su un post: l'aura della persona cambia subito. */
export function useGiveAura(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (value: string | null) =>
      (value === null ? del<{ post: Post }>(`/posts/${postId}/aura`) : put<{ post: Post }>(`/posts/${postId}/aura`, { value })).then((r) => r.post),
    onSuccess: (p) => {
      upsertPostInCache(qc, p);
      void qc.invalidateQueries({ queryKey: postKeys.votes(p.id) });
      // il post esce da «Da fare» e la notifica dice quanto hai dato (dalla 2.30.0)
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      invalidateAura(qc);
    },
  });
}
