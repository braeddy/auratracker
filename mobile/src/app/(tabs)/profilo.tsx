import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActionSheetIOS, Alert, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SettingsIcon } from "@/components/icons";
import { ProfileBody } from "@/components/profile-view";
import { ErrorBox, RoundButton, Spinner, TOP_BAR_HEIGHT, TopBar, useTabBarSpace } from "@/components/ui";
import { useAuth, useCurrentUser } from "@/lib/auth";
import { useProfile } from "@/lib/feed";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { useColors } from "@/theme/colors";

/**
 * Il tuo profilo, come /profilo della webapp (il contenuto è `ProfileBody`, condiviso con i profili degli altri).
 * Ingranaggio: per ora solo «Esci» (le impostazioni arrivano dopo). Tirando giù si aggiorna.
 */
export default function ProfileScreen() {
  const me = useCurrentUser();
  const { logout } = useAuth();
  const c = useColors();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const profile = useProfile(me.id);
  const [scrolled, setScrolled] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;
  const { refreshControl, scrollProps } = usePullRefresh(() => Promise.all([qc.refetchQueries({ queryKey: ["profile", me.id] }), qc.refetchQueries({ queryKey: ["feed"], type: "active" })]), top);

  function settings() {
    const out = () => void logout();
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions({ options: ["Esci", "Annulla"], destructiveButtonIndex: 0, cancelButtonIndex: 1, title: `@${me.username}` }, (i) => i === 0 && out());
    } else {
      Alert.alert(`@${me.username}`, undefined, [{ text: "Annulla", style: "cancel" }, { text: "Esci", style: "destructive", onPress: out }]);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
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
        smallTitle
        scrolled={scrolled}
        right={
          <RoundButton label="Impostazioni" onPress={settings}>
            <SettingsIcon size={22} color={c.ink} />
          </RoundButton>
        }
      />
    </View>
  );
}
