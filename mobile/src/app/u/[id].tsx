import { useQueryClient } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProfileBody } from "@/components/profile-view";
import { ErrorBox, Spinner, TOP_BAR_HEIGHT, TopBar } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useUserProfile } from "@common/stats";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { useWall } from "@/theme/colors";

/**
 * Il profilo di un'altra persona, come /u/:id della webapp. Si apre sopra le schede (come il post), con la freccia
 * indietro; il tuo id porta alla scheda «Profilo». Chi non è amico lo vede privato (solo il riquadro scuro).
 */
export default function UserProfileScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const me = useCurrentUser();
  const wall = useWall();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const profile = useUserProfile(id);
  const [scrolled, setScrolled] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;
  const { refreshControl, scrollProps } = usePullRefresh(() => Promise.all([qc.refetchQueries({ queryKey: ["profile", id] }), qc.refetchQueries({ queryKey: ["feed", id] })]), top);

  if (id === me.id) return <Redirect href="/profilo" />;

  return (
    <View style={[{ flex: 1 }, wall]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
        refreshControl={refreshControl}
        {...scrollProps((e) => setScrolled(e.nativeEvent.contentOffset.y > 2))}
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
