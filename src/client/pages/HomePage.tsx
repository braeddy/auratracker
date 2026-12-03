import { Link } from "react-router";
import { useFeed, useMeSummary } from "../api/posts";
import { Announcement } from "../components/Announcement";
import { AuraNumber } from "../components/AuraNumber";
import { Hero, HeroLabel, HeroShortcuts, heroNumberClass } from "../components/Hero";
import { PlusIcon, UsersIcon } from "../components/icons";
import { LoadMore } from "../components/InfiniteList";
import { PostCard } from "../components/PostCard";
import { EmptyState, ErrorBox, Page, Section, Spinner, TopBar, cx } from "../components/ui";
import { Wordmark } from "../components/Wordmark";
import { useCurrentUser } from "../lib/currentUser";
import { usePullToRefresh } from "../lib/usePullToRefresh";

/** Home: la tua aura e un unico feed con i post scritti dai tuoi amici o su di loro (e su di te). */
export function HomePage() {
  const me = useCurrentUser();
  const summary = useMeSummary();
  const feed = useFeed();
  const ptr = usePullToRefresh(() => Promise.all([feed.refetch(), summary.refetch()]));
  const posts = feed.data?.pages.flatMap((p) => p.items) ?? [];
  const pending = summary.data?.pendingVotes ?? 0;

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
      <div
        aria-hidden={!ptr.pull && !ptr.refreshing}
        className="grid place-items-center overflow-hidden text-brand-ink transition-[height]"
        style={{ height: ptr.refreshing ? 48 : ptr.pull }}
      >
        <Spinner className={cx("size-6", !ptr.refreshing && "animate-none")} />
      </div>
      <Page className="pt-0">
        <Announcement />
        <Hero>
          <HeroLabel>La tua aura</HeroLabel>
          {summary.data ? (
            <AuraNumber value={summary.data.aura} signed className={cx(heroNumberClass, "mt-1 text-white")} />
          ) : (
            <p className={cx(heroNumberClass, "mt-1")}>…</p>
          )}
          <p className="mt-3 text-white/75">
            {pending === 0 ? (
              "Sei in pari: hai dato aura a tutti i post recenti."
            ) : (
              <>
                <span className="font-semibold text-white">{pending}</span> {pending === 1 ? "post aspetta la tua aura" : "post aspettano la tua aura"}
              </>
            )}
          </p>
          <HeroShortcuts
            items={[
              { to: "/nuovo", icon: <PlusIcon className="size-6" strokeWidth={2.6} />, label: "Nuovo post" },
              { to: "/amici", icon: <UsersIcon className="size-6" />, label: "Trova amici" },
            ]}
          />
        </Hero>

        <Section title="Dai tuoi amici">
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
              <div key={p.id} className="animate-rise-in">
                <PostCard post={p} />
              </div>
            ))}
          </div>
          <LoadMore hasMore={!!feed.hasNextPage} loading={feed.isFetchingNextPage} onLoad={() => void feed.fetchNextPage()} />
        </Section>
      </Page>
    </>
  );
}
