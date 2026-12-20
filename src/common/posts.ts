import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import type { CreatePostInput } from "../shared/schemas";
import type { Page, Post, VoteEntry } from "../shared/types";
import { del, get, patch, post, put } from "./http";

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

/** Quale feed: la Home (vuoto), i post su una persona (`user`), scritti da lei (`author`) o i tuoi archiviati. */
export interface FeedFilter {
  user?: string;
  author?: string;
  archived?: boolean;
}

function feedKey(f: FeedFilter) {
  if (f.archived) return postKeys.archived;
  if (f.author) return postKeys.written(f.author);
  return postKeys.feed(f.user);
}

/**
 * Il feed, a pagine. `poll` lo riallinea da solo ogni FEED_POLL_MS (la Home della webapp); nell'app si aggiorna
 * tirando giù e tornando in primo piano.
 */
export function useFeed(filter: FeedFilter = {}, opts: { poll?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: feedKey(filter),
    queryFn: ({ pageParam, signal }) => {
      const qs = new URLSearchParams();
      if (filter.archived) qs.set("archiviati", "1");
      else if (filter.author) qs.set("author", filter.author);
      else if (filter.user) qs.set("user", filter.user);
      if (pageParam) qs.set("cursor", pageParam);
      const q = qs.toString();
      return get<Page<Post>>(`/feed${q ? `?${q}` : ""}`, signal);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: opts.poll ? FEED_POLL_MS : false,
  });
}

/** Archivia un tuo post o lo rimette nel profilo: l'aura resta com'è. */
export function useArchivePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, archived }: { postId: string; archived: boolean }) => put<{ post: Post }>(`/posts/${postId}/archivio`, { archived }).then((r) => r.post),
    onSuccess: (updated) => {
      upsertPostInCache(qc, updated);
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

/** Il post aperto. Parte da quello già in un feed, se c'è, così la pagina si apre subito. */
export function usePost(postId: string) {
  const qc = useQueryClient();
  return useQuery<Post>({
    queryKey: postKeys.detail(postId),
    queryFn: ({ signal }) => get<{ post: Post }>(`/posts/${postId}`, signal).then((r) => r.post),
    placeholderData: () => findPostInFeeds(qc, postId),
    refetchInterval: POST_POLL_MS,
  });
}

function findPostInFeeds(qc: QueryClient, postId: string): Post | undefined {
  for (const [, data] of qc.getQueriesData<InfiniteData<Page<Post>>>({ queryKey: ["feed"] })) {
    for (const page of data?.pages ?? []) {
      const found = page.items.find((x) => x.id === postId);
      if (found) return found;
    }
  }
  return undefined;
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

/** Quando cambia l'aura di qualcuno (post nuovo, aura data, post eliminato) cambiano classifica e profili. */
export function invalidateAura(qc: QueryClient) {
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
      invalidateAura(qc);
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
