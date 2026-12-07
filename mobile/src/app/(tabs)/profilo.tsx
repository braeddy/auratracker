import { randomAuraPhrase } from "@shared/auraPhrases";
import type { UserProfile } from "@shared/types";
import { useMemo, useState } from "react";
import { ActionSheetIOS, Alert, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SettingsIcon } from "@/components/icons";
import { AuraNumber } from "@/components/post-card";
import { PostGrid } from "@/components/post-grid";
import { Avatar, EmptyState, ErrorBox, RoundButton, Spinner, TOP_BAR_HEIGHT, TopBar, Txt, useTabBarSpace } from "@/components/ui";
import { useAuth, useCurrentUser } from "@/lib/auth";
import { useFeed, useProfile } from "@/lib/feed";
import { font, hero, useColors } from "@/theme/colors";

type Tab = "su" | "scritti" | "aura";

/** Il riquadro scuro (.hero-surface): foto, nome, aura con la frase e i tre numeri. */
function ProfileHero({ p, onTab }: { p: UserProfile; onTab: (t: Tab) => void }) {
  const phrase = useMemo(() => randomAuraPhrase(p.aura), [p.aura]);
  const stat = (n: number, label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${n} ${label}`}
      style={({ pressed }) => ({ flex: 1, minHeight: 64, borderRadius: 24, backgroundColor: hero.tile, alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 8, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <Txt style={{ color: "#fff", fontSize: 22, lineHeight: 24, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{n.toLocaleString("it-IT")}</Txt>
      <Txt style={{ color: hero.muted, fontSize: 14 }}>{label}</Txt>
    </Pressable>
  );
  return (
    <View
      style={{
        borderRadius: 32,
        padding: 20,
        paddingTop: 24,
        marginBottom: 16,
        experimental_backgroundImage: [
          `radial-gradient(110% 85% at 100% 0%, ${hero.glowA}, transparent 58%)`,
          `radial-gradient(90% 75% at 0% 100%, ${hero.glowB}, transparent 62%)`,
          `linear-gradient(160deg, ${hero.from}, ${hero.to})`,
        ].join(", "),
        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 0 0 1px rgba(255, 255, 255, 0.06), 0 3px 8px -4px rgba(20, 10, 50, 0.35)",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <View style={{ borderRadius: 46, borderWidth: 4, borderColor: "rgba(255, 255, 255, 0.15)" }}>
          <Avatar user={p.user} size={84} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt accessibilityRole="header" style={{ color: "#fff", fontSize: 24, lineHeight: 30, fontWeight: "800", letterSpacing: -0.48 }}>
            {p.user.displayName}
          </Txt>
          <Txt style={{ color: hero.muted }}>@{p.user.username}</Txt>
        </View>
      </View>

      <View style={{ marginTop: 20 }}>
        <Txt style={{ color: hero.muted }}>La tua aura</Txt>
        <AuraNumber value={p.aura} up={hero.upInk} down={hero.downInk} style={{ marginTop: 4, fontSize: 60, lineHeight: 64, letterSpacing: -2.1 }} />
        <Txt style={{ marginTop: 6, color: "rgba(255, 255, 255, 0.8)", fontSize: 15, lineHeight: 20 }}>{phrase}</Txt>
      </View>

      <View style={{ marginTop: 20, flexDirection: "row", gap: 8 }}>
        {stat(p.postsAboutCount, "post", () => onTab("su"))}
        {stat(p.friendsCount, p.friendsCount === 1 ? "amico" : "amici", () => undefined)}
        {stat(p.postsWrittenCount, p.postsWrittenCount === 1 ? "scritto" : "scritti", () => onTab("scritti"))}
      </View>
    </View>
  );
}

/** Selettore a segmenti con la pillola bianca (Segmented della webapp). */
function Segmented({ value, onChange }: { value: Tab; onChange: (t: Tab) => void }) {
  const c = useColors();
  const options: Array<{ value: Tab; label: string }> = [
    { value: "su", label: "Su di te" },
    { value: "scritti", label: "Scritti" },
    { value: "aura", label: "Aura" },
  ];
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: "row", borderRadius: 999, backgroundColor: c.inkSoft, padding: 4, marginBottom: 16 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={{
              flex: 1,
              minHeight: 40,
              borderRadius: 999,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: on ? (c.scheme === "dark" ? "#403c4b" : "#ffffff") : "transparent",
              boxShadow: on ? "0 1px 2px rgba(0, 0, 0, 0.1), 0 4px 12px -4px rgba(0, 0, 0, 0.16)" : undefined,
            }}
          >
            <Txt style={[font, { fontWeight: "600", color: on ? c.ink : c.muted }]}>{o.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

function PostsTab({ userId, by }: { userId: string; by: "about" | "author" }) {
  const feed = useFeed(by === "about" ? { user: userId } : { author: userId });
  const posts = feed.data?.pages.flatMap((p) => p.items) ?? [];
  if (feed.isPending)
    return (
      <View style={{ alignItems: "center", paddingVertical: 40 }}>
        <Spinner />
      </View>
    );
  if (feed.isError) return <ErrorBox message={feed.error.message} onRetry={() => void feed.refetch()} />;
  if (posts.length === 0)
    return by === "about" ? (
      <EmptyState emoji="🫥" title="Ancora nessun post su di te">
        Quando un amico scrive qualcosa su di te, lo trovi qui.
      </EmptyState>
    ) : (
      <EmptyState emoji="✍️" title="Non hai ancora scritto post">
        Tocca + quando un amico fa qualcosa di epico (o di imbarazzante).
      </EmptyState>
    );
  return <PostGrid posts={posts} by={by} />;
}

/** Il tuo profilo, come /profilo della webapp. Ingranaggio: per ora solo «Esci» (le impostazioni arrivano dopo). */
export default function ProfileScreen() {
  const me = useCurrentUser();
  const { logout } = useAuth();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const profile = useProfile(me.id);
  const [tab, setTab] = useState<Tab>("su");
  const [scrolled, setScrolled] = useState(false);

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
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR_HEIGHT + 8, paddingHorizontal: 16, paddingBottom: tabBarSpace + 16 }}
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
          <>
            <ProfileHero p={profile.data} onTab={setTab} />
            <Segmented value={tab} onChange={setTab} />
            {tab === "aura" ? (
              <EmptyState emoji="📈" title="Il grafico arriva presto">
                Nell'app arriva con la prossima versione. Intanto lo trovi su auratracker.it.
              </EmptyState>
            ) : (
              <PostsTab key={tab} userId={me.id} by={tab === "su" ? "about" : "author"} />
            )}
          </>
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
