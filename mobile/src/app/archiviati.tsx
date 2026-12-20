import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PostGrid } from "@/components/post-grid";
import { Button, EmptyState, ErrorBox, Spinner, TOP_BAR_HEIGHT, TopBar, Txt } from "@/components/ui";
import { useFeed } from "@common/posts";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { useColors, useWall } from "@/theme/colors";

/**
 * I tuoi post archiviati (dalla 0.14.0), come /profilo/archiviati della webapp: dal profilo, sotto «Fatti da te».
 * Li vedi solo tu; l'aura che hanno portato resta. Dal post si possono rimettere nel profilo o eliminare.
 */
export default function ArchivedScreen() {
  const c = useColors();
  const wall = useWall();
  const insets = useSafeAreaInsets();
  const feed = useFeed({ archived: true });
  const posts = feed.data?.pages.flatMap((pg) => pg.items) ?? [];
  const [scrolled, setScrolled] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;
  const { refreshControl, scrollProps } = usePullRefresh(() => feed.refetch(), top);

  return (
    <View style={[{ flex: 1 }, wall]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
        refreshControl={refreshControl}
        {...scrollProps((e) => setScrolled(e.nativeEvent.contentOffset.y > 2))}
        scrollEventThrottle={32}
      >
        <Txt style={{ color: c.muted, lineHeight: 22, marginBottom: 16 }}>
          Li vedi solo tu. L'aura che hanno portato resta, ma nessuno può darne altra. Apri un post per rimetterlo nel profilo o eliminarlo.
        </Txt>
        {feed.isPending ? <Spinner /> : null}
        {feed.isError ? <ErrorBox message={feed.error.message} onRetry={() => void feed.refetch()} /> : null}
        {feed.isSuccess && posts.length === 0 && !feed.hasNextPage ? (
          <EmptyState emoji="🗂️" title="Nessun post archiviato">
            Per archiviare un post che hai fatto aprilo e tocca «Archivia post».
          </EmptyState>
        ) : null}
        {posts.length > 0 ? <PostGrid posts={posts} by="author" /> : null}
        {feed.hasNextPage ? (
          <Button variant="secondary" title="Mostra altri" loading={feed.isFetchingNextPage} onPress={() => void feed.fetchNextPage()} style={{ marginTop: 16 }} />
        ) : null}
      </ScrollView>
      <TopBar title="Archiviati" back bell={false} smallTitle scrolled={scrolled} />
    </View>
  );
}
