import { useScrollToTop } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PostCard } from "@/components/post-card";
import { EmptyState, ErrorBox, Spinner, TOP_BAR_HEIGHT, TopBar, Txt, Wordmark, useTabBarSpace } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useFeed } from "@/lib/feed";
import { onHomeRefresh } from "@/lib/home-refresh";
import { useColors } from "@/theme/colors";

/**
 * Home, come HomePage della webapp: in alto il nome dell'app e la campanella, il saluto grande che scorre via,
 * poi il feed con i post scritti dai tuoi amici o su di loro (e su di te). Tira giù per aggiornare.
 */
export default function HomeScreen() {
  const c = useColors();
  const me = useCurrentUser();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const feed = useFeed();
  const [refreshing, setRefreshing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const list = useRef<FlatList>(null);
  const posts = feed.data?.pages.flatMap((p) => p.items) ?? [];
  useScrollToTop(list);

  async function refresh() {
    setRefreshing(true);
    await feed.refetch().finally(() => setRefreshing(false));
  }

  // Tocco su «Home» quando sei già qui: torna in cima (useScrollToTop) e aggiorna.
  useEffect(() => onHomeRefresh(() => void refresh()));

  const top = insets.top + TOP_BAR_HEIGHT;
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        ref={list}
        data={posts}
        keyExtractor={(p) => p.id}
        // con la tastiera aperta (aura scritta a mano) la lista si accorcia e i tocchi sulle cifre arrivano
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item }) => <PostCard post={item} />}
        contentContainerStyle={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: tabBarSpace + 16, gap: 12 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT, bottom: tabBarSpace }}
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 2)}
        scrollEventThrottle={32}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.brandInk} colors={[c.brand]} progressViewOffset={top} />}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
        }}
        ListHeaderComponent={
          <Txt accessibilityRole="header" style={{ fontSize: 34, lineHeight: 42, fontWeight: "800", letterSpacing: -0.85, paddingBottom: 4 }}>
            Ciao, {me.displayName.split(" ")[0]}
          </Txt>
        }
        ListEmptyComponent={
          feed.isPending ? (
            <View style={{ alignItems: "center", paddingVertical: 40 }}>
              <Spinner />
            </View>
          ) : feed.isError ? (
            <ErrorBox message={feed.error.message} onRetry={() => void feed.refetch()} />
          ) : (
            <EmptyState emoji="🤝" title="Qui vedrai i post sui tuoi amici">
              Aggiungi qualche amico, poi tocca + quando succede qualcosa di epico (o di imbarazzante).
            </EmptyState>
          )
        }
        ListFooterComponent={
          feed.isFetchingNextPage ? (
            <View style={{ alignItems: "center", paddingVertical: 16 }}>
              <Spinner />
            </View>
          ) : feed.isFetchNextPageError ? (
            <ErrorBox message="Non sono riuscito a caricare altri post." onRetry={() => void feed.fetchNextPage()} />
          ) : undefined
        }
      />
      <TopBar title={`Ciao, ${me.displayName.split(" ")[0]}`} left={<Wordmark size={26} />} scrolled={scrolled} />
    </View>
  );
}
