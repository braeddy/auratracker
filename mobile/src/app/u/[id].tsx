import { useQueryClient } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProfileBody } from "@/components/profile-view";
import { ErrorBox, Spinner, TOP_BAR_HEIGHT, TopBar } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useProfile } from "@/lib/feed";
import { brand, useColors, useWall } from "@/theme/colors";

/**
 * Il profilo di un'altra persona, come /u/:id della webapp. Si apre sopra le schede (come il post), con la freccia
 * indietro; il tuo id porta alla scheda «Profilo». Chi non è amico lo vede privato (solo il riquadro scuro).
 */
export default function UserProfileScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const me = useCurrentUser();
  const c = useColors();
  const wall = useWall();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const profile = useProfile(id);
  const [scrolled, setScrolled] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;

  if (id === me.id) return <Redirect href="/profilo" />;

  async function refresh() {
    setRefreshing(true);
    await Promise.all([qc.refetchQueries({ queryKey: ["profile", id] }), qc.refetchQueries({ queryKey: ["feed", "user", id] })]).finally(() => setRefreshing(false));
  }

  return (
    <View style={[{ flex: 1 }, wall]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.brandInk} colors={[brand.hex]} progressViewOffset={top} />}
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 2)}
        scrollEventThrottle={32}
      >
        {profile.isPending ? (
          <View style={{ alignItems: "center", paddingVertical: 40 }}>
            <Spinner />
          </View>
        ) : profile.isError ? (
          <ErrorBox message={profile.error.message} onRetry={() => void profile.refetch()} />
        ) : (
          <ProfileBody p={profile.data} />
        )}
      </ScrollView>
      <TopBar title={profile.data?.user.displayName ?? "Profilo"} smallTitle back scrolled={scrolled} />
    </View>
  );
}
