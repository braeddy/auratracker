import { Link } from "react-router";
import { useFeed } from "../../common/posts";
import { Announcement } from "../components/Announcement";
import { LoaderIcon } from "../components/icons";
import { LoadMore } from "../components/InfiniteList";
import { PostCard } from "../components/PostCard";
import { SeasonBanner } from "../components/SeasonBanner";
import { EmptyState, ErrorBox, Page, Spinner, TopBar, cx } from "../components/ui";
import { Wordmark } from "../components/Wordmark";
import { useCurrentUser } from "../lib/currentUser";
import { useFeedScrollMemory } from "../lib/useFeedScrollMemory";
import { useScrollToPost } from "../lib/useScrollToPost";
import { PULL_THRESHOLD, usePullToRefresh } from "../lib/usePullToRefresh";

/**
 * Home: solo il feed, con i post scritti dai tuoi amici o su di loro (e su di te).
 * Niente riquadro scuro (tolto nella 1.4.7): l'aura sta nel profilo, «+» e «Amici» nella barra in basso.
 */
export function HomePage() {
  const me = useCurrentUser();
  const feed = useFeed({}, { poll: true });
  const ptr = usePullToRefresh(() => feed.refetch());
  const posts = feed.data?.pages.flatMap((p) => p.items) ?? [];
  const offset = ptr.refreshing ? Math.max(ptr.pull, 48) : ptr.pull;

  // Da una notifica (?post=id, dalla 2.7.0; rifatto nella 2.8.1): trova il post, anche nelle pagine dopo,
  // lo tiene al centro mentre si caricano le foto e lo evidenzia. Tutto in lib/useScrollToPost.ts.
  const flash = useScrollToPost(feed);
  // Tornando indietro da un post si riparte dalla scheda dove eri, anche se sopra è cambiato qualcosa (dalla 2.10.2).
  useFeedScrollMemory(posts.length > 0, feed.isFetching && !feed.isFetchingNextPage);

  return (
    <>
      {/* il nome dell'app in alto a sinistra solo sul telefono (sul computer sta già nella barra laterale);
          lì il titolo piccolo non serve, il saluto resta nel titolo grande */}
      <TopBar
        large
        title={`Ciao, ${me.displayName.split(" ")[0]}`}
        left={<Wordmark className="pl-1 text-[1.625rem] lg:hidden" />}
        smallTitleClassName="max-lg:invisible max-lg:w-0"
      />
      {/* «Tira giù per aggiornare»: il contenuto scende con transform (niente ricalcolo della pagina a ogni
          fotogramma) e sopra compare la rotellina. Mentre il dito tira niente transizione, al rilascio la molla. */}
      <div
        className={cx("relative", !ptr.dragging && "transition-transform duration-500 ease-spring")}
        style={{ transform: offset ? `translateY(${offset}px)` : undefined }}
      >
        <div
          aria-hidden={!offset}
          className="pointer-events-none absolute inset-x-0 top-0 grid h-12 -translate-y-full place-items-center text-brand-ink"
          style={{ opacity: ptr.refreshing ? 1 : Math.min(1, offset / PULL_THRESHOLD) }}
        >
          {ptr.refreshing ? (
            <Spinner className="size-6" label="Aggiorno il feed" />
          ) : (
            <span className="block size-6 will-change-transform" style={{ transform: `rotate(${ptr.pull * 5}deg)` }}>
              <LoaderIcon className="size-full" />
            </span>
          )}
        </div>
        <Page className="pt-0">
          <SeasonBanner />
          <Announcement />
          <section aria-label="Feed">
            {feed.isPending && (
              <div className="grid place-items-center py-10 text-brand-ink">
                <Spinner />
              </div>
            )}
            {feed.isError && <ErrorBox error={feed.error} onRetry={() => void feed.refetch()} />}
            {feed.isSuccess && posts.length === 0 && (
              <EmptyState emoji="🤝" title="Qui vedrai i post sui tuoi amici">
                <Link to="/amici" className="font-semibold text-brand-ink">
                  Aggiungi qualche amico
                </Link>
                , poi tocca + quando succede qualcosa di epico (o di imbarazzante).
              </EmptyState>
            )}
            <div className="space-y-3">
              {posts.map((p) => (
                <div
                  key={p.id}
                  id={`post-${p.id}`}
                  className={cx("animate-rise-in rounded-2xl transition-shadow duration-700", flash === p.id && "ring-3 ring-brand")}
                >
                  <PostCard post={p} />
                </div>
              ))}
            </div>
            <LoadMore hasMore={!!feed.hasNextPage} loading={feed.isFetchingNextPage} onLoad={() => void feed.fetchNextPage()} />
          </section>
        </Page>
      </div>
    </>
  );
}
