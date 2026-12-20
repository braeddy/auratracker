import type { Post } from "@shared/types";
import { useQueryClient } from "@tanstack/react-query";
import { useScrollToTop } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { FlatList, View, type ListViewToken } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Announcement } from "@/components/announcement";
import { PostCard } from "@/components/post-card";
import { SeasonBanner } from "@/components/season-banner";
import { EmptyState, ErrorBox, Spinner, TOP_BAR_HEIGHT, TopBar, Txt, Wordmark, useTabBarSpace } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useFeed } from "@common/posts";
import { onHomeRefresh } from "@/lib/home-refresh";
import { markPostSeen, SEEN_AFTER_MS } from "@common/notifications";
import { useScrollToPost } from "@/lib/use-scroll-to-post";
import { usePullRefresh } from "@/lib/use-pull-refresh";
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
  const [scrolled, setScrolled] = useState(false);
  const qc = useQueryClient();
  const list = useRef<FlatList<Post>>(null);
  const heights = useRef(new Map<string, number>());
  const touched = useRef(false);
  const posts = feed.data?.pages.flatMap((p) => p.items) ?? [];
  useScrollToTop(list);

  // Tocco su «Home» quando sei già qui: torna in cima (useScrollToTop) e aggiorna.
  const top = insets.top + TOP_BAR_HEIGHT;
  const { refresh, refreshControl, scrollProps } = usePullRefresh(() => feed.refetch(), top);
  useEffect(() => onHomeRefresh(() => void refresh()), [refresh]);

  // Da una notifica (`/?post=<id>`): la Home scorre fino al post e lo evidenzia.
  const flash = useScrollToPost({ list, feed, heights, top, bottom: tabBarSpace, touched });

  // Un post visto per 1 s (metà della scheda, o metà dello schermo se è più alta) segna lette le sue notifiche.
  const seen = useRef([
    { viewabilityConfig: { itemVisiblePercentThreshold: 50, minimumViewTime: SEEN_AFTER_MS }, onViewableItemsChanged: onSeen },
    { viewabilityConfig: { viewAreaCoveragePercentThreshold: 50, minimumViewTime: SEEN_AFTER_MS }, onViewableItemsChanged: onSeen },
  ]).current;
  function onSeen({ changed }: { changed: ListViewToken[] }) {
    for (const t of changed) if (t.isViewable && t.item) markPostSeen(qc, (t.item as Post).id);
  }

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
        renderItem={({ item }) => (
          <View onLayout={(e) => heights.current.set(item.id, e.nativeEvent.layout.height)}>
            <PostCard post={item} highlight={flash === item.id} />
          </View>
        )}
        // senza, la lista non ridisegna le schede quando si accende o spegne l'anello
        extraData={flash}
        viewabilityConfigCallbackPairs={seen}
        onScrollToIndexFailed={(info) => list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false })}
        contentContainerStyle={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: tabBarSpace + 16, gap: 12 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT, bottom: tabBarSpace }}
        {...scrollProps((e) => setScrolled(e.nativeEvent.contentOffset.y > 2), () => (touched.current = true))}
        scrollEventThrottle={32}
        refreshControl={refreshControl}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
        }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Txt accessibilityRole="header" style={{ fontSize: 34, lineHeight: 42, fontWeight: "800", letterSpacing: -0.85, paddingBottom: 4 }}>
              Ciao, {me.displayName.split(" ")[0]}
            </Txt>
            <SeasonBanner />
            <Announcement />
          </View>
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
      <TopBar title={`Ciao, ${me.displayName.split(" ")[0]}`} left={<Wordmark size={32} />} scrolled={scrolled} />
    </View>
  );
}
