import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { router, useScrollToTop } from "expo-router";
import { ScrollView, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SettingsIcon } from "@/components/icons";
import { ProfileBody } from "@/components/profile-view";
import { ErrorBox, RoundButton, Spinner, TOP_BAR_HEIGHT, TopBar, useTabBarSpace } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useUserProfile } from "@common/stats";
import { onTabRefresh } from "@/lib/home-refresh";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { useColors } from "@/theme/colors";

/**
 * Il tuo profilo, come /profilo della webapp (il contenuto è `ProfileBody`, condiviso con i profili degli altri).
 * L'ingranaggio apre le Impostazioni (dall'app 0.26.0); «Modifica profilo» sta nel riquadro. Tirando giù si aggiorna.
 */
export default function ProfileScreen() {
  const me = useCurrentUser();
  const c = useColors();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const profile = useUserProfile(me.id);
  const [scrolled, setScrolled] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;
  const { refresh, refreshControl, scrollProps } = usePullRefresh(() => Promise.all([qc.refetchQueries({ queryKey: ["profile", me.id] }), qc.refetchQueries({ queryKey: ["feed"], type: "active" })]), top);
  // tocco su «Profilo» quando sei già qui: torna in cima e aggiorna, come la Home (dalla 0.23.0)
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroller);
  useEffect(() => onTabRefresh("profilo", () => void refresh()), [refresh]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: tabBarSpace + 16 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT, bottom: tabBarSpace }}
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
      <TopBar
        title="Profilo"
        titleInBar
        scrolled={scrolled}
        right={
          <RoundButton label="Impostazioni" onPress={() => router.push("/impostazioni")}>
            <SettingsIcon size={22} color={c.ink} />
          </RoundButton>
        }
      />
    </View>
  );
}
