import { useFeed } from "../../common/posts";
import { LoadMore } from "../components/InfiniteList";
import { PostGrid } from "../components/PostGrid";
import { EmptyState, ErrorBox, Page, Spinner, TopBar } from "../components/ui";

/**
 * /profilo/archiviati — i tuoi post archiviati (dalla 2.19.0). Li vedi solo tu; l'aura che hanno portato resta.
 * Dal post si possono rimettere nel profilo o eliminare.
 */
export function ArchivedPage() {
  const posts = useFeed({ archived: true });
  const list = posts.data?.pages.flatMap((pg) => pg.items) ?? [];
  return (
    <>
      <TopBar title="Archiviati" back="/profilo?vista=scritti" />
      <Page>
        <p className="mb-4 text-base text-muted">
          Li vedi solo tu. L'aura che hanno portato resta, ma nessuno può darne altra. Apri un post per rimetterlo nel profilo o eliminarlo.
        </p>
        {posts.isPending && (
          <div className="grid place-items-center py-10">
            <Spinner className="text-brand-ink" />
          </div>
        )}
        {posts.isError && <ErrorBox error={posts.error} onRetry={() => void posts.refetch()} />}
        {posts.isSuccess && list.length === 0 && !posts.hasNextPage && (
          <EmptyState emoji="🗂️" title="Nessun post archiviato">
            Per archiviare un post che hai fatto aprilo e tocca «Archivia post».
          </EmptyState>
        )}
        {list.length > 0 && <PostGrid posts={list} by="author" />}
        <LoadMore hasMore={!!posts.hasNextPage} loading={posts.isFetchingNextPage} onLoad={() => void posts.fetchNextPage()} />
      </Page>
    </>
  );
}
