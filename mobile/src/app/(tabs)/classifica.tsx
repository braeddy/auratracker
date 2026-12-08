import { splitLeaderboard } from "@shared/leaderboard";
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

/**
 * Andamento rispetto a 7 giorni fa, piccolo sotto l'aura: solo la freccia col numero, come Trend della webapp.
 * Niente se è allo stesso posto o se 7 giorni fa non era in classifica (dalla 0.12.1).
 */
function Trend({ e }: { e: LeaderboardEntry }) {
  const c = useColors();
  if (e.weekAgoRank === null) return null;
  const diff = e.weekAgoRank - e.rank;
  if (diff === 0) return null;
  const up = diff > 0;
  const n = Math.abs(diff);
  const color = up ? c.upInk : c.downInk;
  const Icon = up ? ArrowUpIcon : ArrowDownIcon;
  return (
    <View accessible accessibilityLabel={up ? `Sale di ${n}` : `Scende di ${n}`} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
      <Icon size={14} color={color} strokeWidth={2.8} />
      <Txt style={{ fontSize: 12, fontWeight: "700", color, fontVariant: ["tabular-nums"] }}>{n}</Txt>
    </View>
  );
}

/** Una riga della classifica: posizione (o emoji), foto, nome, aura e andamento. */
function Row({ e, first, badge }: { e: LeaderboardEntry; first: boolean; badge?: { emoji: string; label: string } }) {
  const c = useColors();
  const me = useCurrentUser();
  const openProfile = useOpenProfile();
  const mine = e.user.id === me.id;
  return (
    <Pressable
      onPress={() => openProfile(e.user.id)}
      accessibilityRole="link"
      style={({ pressed }) => ({
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: c.line,
        backgroundColor: pressed ? c.fill : mine ? `${c.brandSoft}99` : undefined,
      })}
    >
      <Txt style={{ width: 28, textAlign: "center", fontSize: 18, fontWeight: "800", color: c.muted, fontVariant: ["tabular-nums"] }}>{badge ? badge.emoji : e.rank}</Txt>
      <Avatar user={e.user} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt numberOfLines={1} style={{ fontWeight: "600" }}>
          {e.user.displayName}
          {mine ? <Txt style={{ fontWeight: "400", color: c.muted }}> (tu)</Txt> : null}
        </Txt>
        {badge ? <Txt style={{ fontSize: 14, color: c.muted }}>{`${badge.label} · ${e.rank}°`}</Txt> : null}
      </View>
      <View style={{ maxWidth: "45%", alignItems: "flex-end" }}>
        <AuraNumber value={e.aura} style={{ fontSize: 18 }} />
        <Trend e={e} />
      </View>
    </Pressable>
  );
}

const PODIUM = [
  { place: 2, medal: "🥈", avatar: 52 },
  { place: 1, medal: "👑", avatar: 68 },
  { place: 3, medal: "🥉", avatar: 52 },
];

/** Nell'ordine della classifica (dalla 2.18.1): l'ultimo in fondo. Con meno di 3 peggiori si parte dalla fine. */
const WORST = [
  { emoji: "😬", label: "Terzultimo" },
  { emoji: "🤡", label: "Penultimo" },
  { emoji: "💀", label: "Ultimo posto" },
];

/** Il podio nel riquadro scuro: secondo, primo, terzo, ognuno in una sua tessera; in alto la tua posizione. */
function Podium({ podium, myRank, total }: { podium: LeaderboardEntry[]; myRank?: number; total: number }) {
  const c = useColors();
  const me = useCurrentUser();
  const openProfile = useOpenProfile();
  return (
    <View style={[heroSurface, { marginBottom: 24 }]}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <Txt style={{ color: hero.muted }}>Il podio</Txt>
        {myRank !== undefined ? <Txt style={{ fontSize: 14, fontWeight: "600", color: hero.muted }}>{`Tu sei ${myRank}° su ${total}`}</Txt> : null}
      </View>
      <View style={{ marginTop: 16, flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        {PODIUM.map(({ place, medal, avatar }) => {
          const e = podium[place - 1];
          if (!e) return <View key={place} style={{ flex: 1 }} />;
          const first = place === 1;
          return (
            <Pressable
              key={place}
              onPress={() => openProfile(e.user.id)}
              accessibilityRole="link"
              accessibilityLabel={`${place}° posto, ${e.user.displayName}`}
              style={({ pressed }) => ({
                flex: 1,
                minWidth: 0,
                alignItems: "center",
                borderRadius: 16,
                paddingHorizontal: 6,
                paddingVertical: first ? 16 : 12,
                backgroundColor: first ? "rgba(255, 255, 255, 0.14)" : "rgba(255, 255, 255, 0.08)",
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Txt style={{ fontSize: first ? 28 : 22, lineHeight: first ? 32 : 26 }}>{medal}</Txt>
              <View style={{ marginTop: 8, borderRadius: avatar, borderWidth: 4, borderColor: first ? c.brandLight : "rgba(255, 255, 255, 0.2)" }}>
                <Avatar user={e.user} size={avatar} />
              </View>
              <Txt numberOfLines={1} style={{ marginTop: 8, color: "#fff", fontWeight: "600" }}>
                {e.user.id === me.id ? "Tu" : e.user.displayName.split(" ")[0]}
              </Txt>
              <AuraNumber value={e.aura} up={hero.upInk} down={hero.downInk} style={{ fontSize: first ? 20 : 16, fontWeight: "700" }} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Classifica tra te e i tuoi amici, come /classifica della webapp (rifatta nell'app 0.12.0): il podio, chi sta in mezzo
 * e in fondo i tre peggiori, ognuno una volta sola, con l'andamento rispetto a 7 giorni fa. Un tocco apre il profilo. Tirando giù si aggiorna.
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
  const parts = lb.data ? splitLeaderboard(lb.data) : null;
  const myRank = lb.data?.find((e) => e.user.id === me.id)?.rank;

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
        {lb.data && parts && !alone ? (
          <>
            <Podium podium={parts.podium} myRank={myRank} total={lb.data.length} />
            {parts.middle.length > 0 ? (
              <Section title="Classifica">
                <View style={{ borderRadius: 16, backgroundColor: c.card, overflow: "hidden" }}>
                  {parts.middle.map((e, i) => (
                    <Row key={e.user.id} e={e} first={i === 0} />
                  ))}
                </View>
              </Section>
            ) : null}
            {parts.worst.length > 0 ? (
              <Section title="I peggiori">
                <View style={{ borderRadius: 16, backgroundColor: c.card, overflow: "hidden", borderWidth: 1, borderColor: `${c.downInk}40` }}>
                  {parts.worst.map((e, i) => (
                    <Row key={e.user.id} e={e} first={i === 0} badge={WORST[WORST.length - parts.worst.length + i]} />
                  ))}
                </View>
              </Section>
            ) : null}
            <Txt style={{ paddingHorizontal: 4, fontSize: 14, color: c.muted }}>Tu e tutti i tuoi amici, per aura totale. Le frecce confrontano con 7 giorni fa.</Txt>
          </>
        ) : null}
      </ScrollView>
      <TopBar title="Classifica" titleInBar scrolled={scrolled} />
    </View>
  );
}
