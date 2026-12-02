import { Link } from "react-router";
import { useFeed } from "../api/posts";
import { LoadMore } from "../components/InfiniteList";
import { PlusIcon } from "../components/icons";
import { PostCard } from "../components/PostCard";
import { EmptyState, ErrorBox, Spinner, cx } from "../components/ui";
import { usePullToRefresh } from "../lib/usePullToRefresh";
import { GroupHeader, useGroupContext } from "./GroupLayout";

export function FeedPage() {
  const { group } = useGroupContext();
  const feed = useFeed(group.id);
  const ptr = usePullToRefresh(() => feed.refetch());
  const posts = feed.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <GroupHeader group={group} />
      <div
        aria-hidden={!ptr.pull && !ptr.refreshing}
        className="grid place-items-center overflow-hidden text-aura-400 transition-[height]"
        style={{ height: ptr.refreshing ? 48 : ptr.pull }}
      >
        <Spinner className={cx("size-6", !ptr.refreshing && "animate-none")} />
      </div>
      <main className="px-safe space-y-3 pt-1 pb-24">
        {feed.isPending && (
          <div className="grid place-items-center py-10 text-aura-400">
            <Spinner />
          </div>
        )}
        {feed.isError && <ErrorBox error={feed.error} onRetry={() => void feed.refetch()} />}
        {feed.isSuccess && posts.length === 0 && (
          <EmptyState emoji="📭" title="Ancora nessun post">
            Successo qualcosa di epico (o di imbarazzante)? Tocca <b>+</b> e proponi quanta aura assegnare.
          </EmptyState>
        )}
        {posts.map((p) => (
          <div key={p.id} className="animate-rise">
            <PostCard post={p} />
          </div>
        ))}
        <LoadMore hasMore={!!feed.hasNextPage} loading={feed.isFetchingNextPage} onLoad={() => void feed.fetchNextPage()} />
      </main>
      <Link
        to={`/g/${group.id}/nuovo`}
        aria-label="Nuovo post"
        className="fixed right-[max(1.25rem,env(safe-area-inset-right))] bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 grid size-14 place-items-center rounded-full bg-gradient-to-br from-aura-500 to-aura-600 text-white shadow-xl shadow-aura-500/40 transition active:scale-90 min-[32rem]:right-[calc(50%-15rem)]"
      >
        <PlusIcon className="size-7" strokeWidth={2.5} />
      </Link>
    </>
  );
}
