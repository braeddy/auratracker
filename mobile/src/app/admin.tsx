import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoardTab } from "@/components/admin-board";
import { OverviewTab } from "@/components/admin-overview";
import { CommunityTab, UsersTab } from "@/components/admin-people";
import { Segmented } from "@/components/settings-ui";
import { EmptyState, TOP_BAR_HEIGHT, TopBar } from "@/components/ui";
import { useIsAdmin } from "@/lib/account";
import { adminKeys } from "@/lib/admin";
import { usePullRefresh } from "@/lib/use-pull-refresh";

const TABS = [
  { value: "stato", label: "Stato" },
  { value: "bacheca", label: "Bacheca" },
  { value: "utenti", label: "Utenti" },
  { value: "post", label: "Post" },
] as const;
type TabId = (typeof TABS)[number]["value"];

/**
 * Dashboard admin dell'app (dalla 0.9.0), con le stesse API di AdminPage della webapp: quattro sezioni (`?tab=`).
 * La vedono solo gli username in ADMIN_USERNAMES: per gli altri le API rispondono 404 e qui c'è «Pagina non trovata».
 * Tirando giù si ricarica tutto.
 */
export default function AdminScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<TabId>(TABS.some((t) => t.value === params.tab) ? (params.tab as TabId) : "stato");
  const isAdmin = useIsAdmin();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;
  const { refreshControl, scrollProps } = usePullRefresh(() => qc.refetchQueries({ queryKey: adminKeys.all, type: "active" }), top);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={refreshControl}
        {...scrollProps((e) => setScrolled(e.nativeEvent.contentOffset.y > 2))}
        scrollEventThrottle={32}
      >
        {isAdmin ? (
          <>
            <Segmented
              label="Sezione della dashboard"
              options={TABS.map((t) => ({ value: t.value, label: t.label }))}
              value={tab}
              onChange={(id) => {
                setTab(id);
                router.setParams({ tab: id });
              }}
              style={{ marginBottom: 20 }}
            />
            {tab === "stato" ? <OverviewTab /> : tab === "bacheca" ? <BoardTab /> : tab === "utenti" ? <UsersTab /> : <CommunityTab />}
          </>
        ) : (
          <EmptyState emoji="🔍" title="Pagina non trovata" />
        )}
      </ScrollView>
      <TopBar title="Dashboard admin" back bell={false} smallTitle scrolled={scrolled} />
    </View>
  );
}
