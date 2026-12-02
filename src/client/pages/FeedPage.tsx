import { useFeed } from "../api/posts";
import { useLeaderboard } from "../api/stats";
import { AuraNumber } from "../components/AuraNumber";
import { Hero, HeroLabel, HeroShortcuts, heroNumberClass } from "../components/Hero";
import { LoadMore } from "../components/InfiniteList";
import { LinkIcon, PlusIcon, TrophyIcon } from "../components/icons";
import { PostCard } from "../components/PostCard";
import { EmptyState, ErrorBox, Page, Section, Spinner, cx } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { usePullToRefresh } from "../lib/usePullToRefresh";
import { GroupHeader, useGroupContext } from "./GroupLayout";

export function FeedPage() {
  const { group } = useGroupContext();
  const me = useCurrentUser();
  const feed = useFeed(group.id);
  const lb = useLeaderboard(group.id);
  const ptr = usePullToRefresh(() => Promise.all([feed.refetch(), lb.refetch()]));
  const posts = feed.data?.pages.flatMap((p) => p.items) ?? [];
  const mine = lb.data?.find((e) => e.user.id === me.id);

  return (
    <>
      <GroupHeader group={group} />
      <div
        aria-hidden={!ptr.pull && !ptr.refreshing}
        className="grid place-items-center overflow-hidden text-brand-ink transition-[height]"
        style={{ height: ptr.refreshing ? 48 : ptr.pull }}
      >
        <Spinner className={cx("size-6", !ptr.refreshing && "animate-none")} />
      </div>
      <Page className="pt-0">
        <Hero>
          <HeroLabel>La tua aura</HeroLabel>
          <AuraNumber value={group.myAura} signed className={cx(heroNumberClass, "mt-1 text-white")} />
          <p className="mt-3 text-white/75">
            {mine ? (
              <>
                <span className="font-semibold text-white">{mine.rank}°</span> su {lb.data!.length} in classifica
              </>
            ) : (
              " "
            )}
            {group.pendingVotes > 0 && (
              <>
                {" · "}
                <span className="font-semibold text-white">{group.pendingVotes}</span> {group.pendingVotes === 1 ? "voto ti aspetta" : "voti ti aspettano"}
              </>
            )}
          </p>
          <HeroShortcuts
            items={[
              { to: `/g/${group.id}/nuovo`, icon: <PlusIcon className="size-6" strokeWidth={2.6} />, label: "Nuovo post" },
              { to: `/g/${group.id}/classifica`, icon: <TrophyIcon className="size-6" />, label: "Classifica" },
              { to: `/g/${group.id}/impostazioni`, icon: <LinkIcon className="size-6" />, label: "Invita" },
            ]}
          />
        </Hero>

        <Section title="Post">
          {feed.isPending && (
            <div className="grid place-items-center py-10 text-brand-ink">
              <Spinner />
            </div>
          )}
          {feed.isError && <ErrorBox error={feed.error} onRetry={() => void feed.refetch()} />}
          {feed.isSuccess && posts.length === 0 && (
            <EmptyState emoji="📭" title="Ancora nessun post">
              Successo qualcosa di epico (o di imbarazzante)? Tocca + e proponi quanta aura dare.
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
