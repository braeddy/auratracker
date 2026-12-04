import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useFeed } from "../api/posts";
import { Announcement } from "../components/Announcement";
import { LoaderIcon } from "../components/icons";
import { LoadMore } from "../components/InfiniteList";
import { PostCard } from "../components/PostCard";
import { EmptyState, ErrorBox, Page, Spinner, TopBar, cx } from "../components/ui";
import { Wordmark } from "../components/Wordmark";
import { useCurrentUser } from "../lib/currentUser";
import { PULL_THRESHOLD, usePullToRefresh } from "../lib/usePullToRefresh";

/**
 * Home: solo il feed, con i post scritti dai tuoi amici o su di loro (e su di te).
 * Niente riquadro scuro (tolto nella 1.4.7): l'aura sta nel profilo, «+» e «Amici» nella barra in basso.
 */
export function HomePage() {
  const me = useCurrentUser();
  const feed = useFeed();
  const ptr = usePullToRefresh(() => feed.refetch());
  const posts = feed.data?.pages.flatMap((p) => p.items) ?? [];
  const offset = ptr.refreshing ? Math.max(ptr.pull, 48) : ptr.pull;

  // Da una notifica (?post=id, dalla 2.7.0): la Home scorre fino al post e lo evidenzia per un attimo.
  // Se il post non è tra quelli caricati resta in cima. Il parametro si toglie, così indietro non riscorre.
  const [params, setParams] = useSearchParams();
  const target = params.get("post");
  const [flash, setFlash] = useState<string | null>(null);
  const loaded = feed.isSuccess;
  useEffect(() => {
    if (!target || !loaded) return;
    const done = () =>
      setParams(
        (p) => {
          p.delete("post");
          return p;
        },
        { replace: true, preventScrollReset: true },
      );
    // dopo il ripristino dello scroll del router (che porta in cima le pagine nuove)
    const t = setTimeout(() => {
      const el = document.getElementById(`post-${target}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setFlash(target);
        setTimeout(() => setFlash((f) => (f === target ? null : f)), 1600);
      }
      done();
    }, 60);
    return () => clearTimeout(t);
  }, [target, loaded, setParams]);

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
                  className={cx("animate-rise-in scroll-mt-24 rounded-2xl transition-shadow duration-700", flash === p.id && "ring-3 ring-brand")}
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
