import type { LeaderboardEntry } from "@shared/types";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowDownIcon, ArrowUpIcon } from "@/components/icons";
import { AuraNumber } from "@/components/post-card";
import { Avatar, EmptyState, ErrorBox, heroSurface, Section, Spinner, TOP_BAR_HEIGHT, TopBar, Txt, useTabBarSpace } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useOpenProfile } from "@/lib/profile-link";
import { useLeaderboard } from "@/lib/stats";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { hero, useColors } from "@/theme/colors";

/** Andamento rispetto a 7 giorni fa: sempre icona + parola, mai solo il colore (Trend della webapp). */
function Trend({ e }: { e: LeaderboardEntry }) {
  const c = useColors();
  if (e.weekAgoRank === null) return <Txt style={{ fontSize: 14, color: c.muted }}>Nuovo</Txt>;
  const diff = e.weekAgoRank - e.rank;
  if (diff === 0) return <Txt style={{ fontSize: 14, color: c.muted }}>Stesso posto</Txt>;
  const up = diff > 0;
  const color = up ? c.upInk : c.downInk;
  const Icon = up ? ArrowUpIcon : ArrowDownIcon;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
      <Icon size={16} color={color} strokeWidth={2.6} />
      <Txt style={{ fontSize: 14, fontWeight: "600", color }}>{up ? `Sale di ${diff}` : `Scende di ${-diff}`}</Txt>
    </View>
  );
}

const PODIUM = [
  { place: 2, height: 64, medal: "🥈", avatar: 56 },
  { place: 1, height: 96, medal: "👑", avatar: 72 },
  { place: 3, height: 40, medal: "🥉", avatar: 56 },
];

/** Il podio nel riquadro scuro: secondo, primo, terzo. */
function Podium({ entries }: { entries: LeaderboardEntry[] }) {
  const c = useColors();
  const openProfile = useOpenProfile();
  return (
    <View style={[heroSurface, { paddingBottom: 0, marginBottom: 24 }]}>
      <Txt style={{ color: hero.muted }}>Il podio</Txt>
      <View style={{ marginTop: 16, flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        {PODIUM.map(({ place, height, medal, avatar }) => {
          const e = entries[place - 1];
          if (!e) return <View key={place} style={{ flex: 1 }} />;
          return (
            <Pressable
              key={place}
              onPress={() => openProfile(e.user.id)}
              accessibilityRole="link"
              accessibilityLabel={`${place}° posto, ${e.user.displayName}`}
              style={({ pressed }) => ({ flex: 1, minWidth: 0, alignItems: "center", opacity: pressed ? 0.75 : 1 })}
            >
              <Txt style={{ fontSize: 24, lineHeight: 28 }}>{medal}</Txt>
              <View style={{ marginTop: 4, borderRadius: avatar, borderWidth: 4, borderColor: place === 1 ? c.brandLight : "rgba(255, 255, 255, 0.2)" }}>
                <Avatar user={e.user} size={avatar} />
              </View>
              <Txt numberOfLines={1} style={{ marginTop: 8, color: "#fff", fontWeight: "600" }}>
                {e.user.displayName.split(" ")[0]}
              </Txt>
              <AuraNumber value={e.aura} up={hero.upInk} down={hero.downInk} style={{ fontSize: place === 1 ? 20 : 16 }} />
              <View style={{ marginTop: 8, width: "100%", height, borderTopLeftRadius: 16, borderTopRightRadius: 16, backgroundColor: hero.tile, alignItems: "center", justifyContent: "center" }}>
                <Txt style={{ fontSize: 28, fontWeight: "800", color: "rgba(255, 255, 255, 0.8)" }}>{place}</Txt>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Classifica tra te e i tuoi amici, come /classifica della webapp: il podio e la classifica completa con l'andamento
 * rispetto a 7 giorni fa. Un tocco apre il profilo. Tirando giù si aggiorna.
 */
export default function LeaderboardScreen() {
  const me = useCurrentUser();
  const c = useColors();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const openProfile = useOpenProfile();
  const lb = useLeaderboard();
  const [scrolled, setScrolled] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;
  const { refreshControl, scrollProps } = usePullRefresh(() => qc.refetchQueries({ queryKey: ["leaderboard"] }), top);
  const alone = lb.data !== undefined && lb.data.length <= 1;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: tabBarSpace + 16 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT, bottom: tabBarSpace }}
        refreshControl={refreshControl}
        {...scrollProps((e) => setScrolled(e.nativeEvent.contentOffset.y > 2))}
        scrollEventThrottle={32}
      >
        {lb.isPending ? (
          <View style={{ alignItems: "center", paddingVertical: 40 }}>
            <Spinner />
          </View>
        ) : null}
        {lb.isError ? <ErrorBox message={lb.error.message} onRetry={() => void lb.refetch()} /> : null}
        {alone ? (
          <EmptyState emoji="🏆" title="Ancora nessun amico">
            Qui gareggi con i tuoi amici: chi ha più aura sale sul podio.{" "}
            <Txt onPress={() => router.navigate("/amici")} accessibilityRole="link" style={{ fontWeight: "600", color: c.brandInk }}>
              Trova amici
            </Txt>
          </EmptyState>
        ) : null}
        {lb.data && !alone ? (
          <>
            <Podium entries={lb.data} />
            <Section title="Classifica completa">
              <View style={{ borderRadius: 16, backgroundColor: c.card, overflow: "hidden" }}>
                {lb.data.map((e, i) => {
                  const mine = e.user.id === me.id;
                  return (
                    <Pressable
                      key={e.user.id}
                      onPress={() => openProfile(e.user.id)}
                      accessibilityRole="link"
                      style={({ pressed }) => ({
                        minHeight: 64,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        paddingHorizontal: 16,
                        paddingVertical: 12,
                        borderTopWidth: i > 0 ? 1 : 0,
                        borderTopColor: c.line,
                        backgroundColor: pressed ? c.fill : mine ? `${c.brandSoft}99` : undefined,
                      })}
                    >
                      <Txt style={{ width: 24, textAlign: "center", fontSize: 18, fontWeight: "800", color: c.muted, fontVariant: ["tabular-nums"] }}>{e.rank}</Txt>
                      <Avatar user={e.user} size={40} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Txt style={{ fontWeight: "600" }}>
                          {e.user.displayName}
                          {mine ? <Txt style={{ fontWeight: "400", color: c.muted }}> (tu)</Txt> : null}
                        </Txt>
                        <Trend e={e} />
                      </View>
                      <AuraNumber value={e.aura} style={{ maxWidth: "45%", textAlign: "right", fontSize: 18 }} />
                    </Pressable>
                  );
                })}
              </View>
              <Txt style={{ marginTop: 8, paddingHorizontal: 4, fontSize: 14, color: c.muted }}>Tu e tutti i tuoi amici, per aura totale. Le frecce confrontano con 7 giorni fa.</Txt>
            </Section>
          </>
        ) : null}
      </ScrollView>
      <TopBar title="Classifica" titleInBar scrolled={scrolled} />
    </View>
  );
}
