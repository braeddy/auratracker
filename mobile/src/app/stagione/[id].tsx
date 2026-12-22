import { compareAura, formatFull } from "@shared/aura";
import { TIER_RULES, tierInfo } from "@shared/seasons";
import type { RecapPost, SeasonRecap } from "@shared/types";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, type ReactNode } from "react";
import { Platform, Pressable, Share, View, type TextStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AuraChart } from "@/components/aura-chart";
import { AuraNumber } from "@/components/post-card";
import { Story, type StorySlide } from "@/components/story";
import { Avatar, Button, ErrorBox, heroSurface, Spinner, Txt } from "@/components/ui";
import { useInviteUrl } from "@common/invites";
import { useCurrentUser } from "@/lib/auth";
import { useMarkRecapSeen, useSeasonRecap } from "@common/seasons";
import { hero, useColors } from "@/theme/colors";
import { UserName } from "@/components/badges";

const BIG: TextStyle = { fontSize: 56, lineHeight: 62, letterSpacing: -2 };

/** «2026-12-24» → «24 dicembre» (il giorno è già in ora italiana). */
function dayLabel(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString("it-IT", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** Aura con tutte le cifre e il segno, verde o rossa sul fondo scuro (il bilancio non abbrevia). */
function FullAura({ value, style }: { value: string; style?: TextStyle }) {
  const v = BigInt(value);
  const color = v > 0n ? hero.upInk : v < 0n ? hero.downInk : "#fff";
  return <Txt style={[{ color, fontWeight: "800", fontVariant: ["tabular-nums"] }, style]}>{formatFull(v, true)}</Txt>;
}

function Kicker({ children }: { children: ReactNode }) {
  return <Txt style={{ color: hero.muted, fontSize: 16, fontWeight: "600" }}>{children}</Txt>;
}

function Big({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return <Txt style={[{ marginTop: 8, color: "#fff", fontSize: 32, lineHeight: 38, fontWeight: "800", letterSpacing: -0.6 }, style]}>{children}</Txt>;
}

function Tile({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[{ borderRadius: 16, backgroundColor: hero.tile, padding: 16 }, style]}>{children}</View>;
}

const small = { color: hero.muted, fontSize: 14 } as const;

function PostSlide({ title, post, good }: { title: string; post: RecapPost; good: boolean }) {
  return (
    <>
      <Kicker>{title}</Kicker>
      <FullAura value={post.delta} style={{ ...BIG, marginTop: 8 }} />
      <Pressable onPress={() => router.push(`/p/${post.postId}`)} accessibilityRole="link" style={{ marginTop: 24, borderRadius: 16, overflow: "hidden", backgroundColor: hero.tile }}>
        {post.imageUrl ? <Image source={{ uri: post.imageUrl }} style={{ width: "100%", aspectRatio: 4 / 3 }} contentFit="cover" /> : null}
        <Txt style={{ padding: 16, color: "rgba(255, 255, 255, 0.9)", fontSize: 16 }}>
          {post.preview ?? (good ? "Un post che non c'è più, ma l'aura è rimasta." : "Un post che non c'è più (per fortuna).")}
        </Txt>
      </Pressable>
    </>
  );
}

type Slide = StorySlide;

/** Le schermate del bilancio, saltando quelle senza dati (come SeasonRecapPage della webapp). */
function buildSlides(r: SeasonRecap): Slide[] {
  const tier = r.tier ? tierInfo(r.tier) : null;
  const positive = compareAura(r.aura, "0") >= 0;
  const slides: Slide[] = [
    {
      key: "intro",
      body: (
        <View style={{ alignItems: "center" }}>
          <Txt style={{ fontSize: 80, lineHeight: 92 }}>{r.season.emoji}</Txt>
          <Big style={{ fontSize: 36, lineHeight: 42, textAlign: "center" }}>{`${r.season.name} è finita`}</Big>
          <Txt style={{ marginTop: 12, color: "rgba(255, 255, 255, 0.8)", fontSize: 18, textAlign: "center" }}>Vediamo com'è andata la tua stagione.</Txt>
        </View>
      ),
    },
    {
      key: "aura",
      body: (
        <>
          <Kicker>Hai chiuso la stagione con</Kicker>
          <FullAura value={r.aura} style={{ ...BIG, marginTop: 8 }} />
          <Txt style={{ marginTop: 8, color: "rgba(255, 255, 255, 0.8)", fontSize: 18 }}>{positive ? "di aura." : "di aura. Succede."}</Txt>
          {tier ? (
            <Tile style={{ marginTop: 32, flexDirection: "row", alignItems: "center", gap: 16 }}>
              <Txt style={{ fontSize: 48, lineHeight: 56 }}>{tier.emoji}</Txt>
              <View style={{ flex: 1 }}>
                <Txt style={small}>La tua fascia</Txt>
                <Txt style={{ fontSize: 24, fontWeight: "800", color: tier.tier === "silver" ? "#d4d4d8" : tier.color }}>{tier.label}</Txt>
                <Txt style={small}>{r.tier === "cursed" ? "Il trofeo resta nel profilo. Anche questo." : "Trofeo nel profilo e cornice intorno alla foto."}</Txt>
              </View>
            </Tile>
          ) : (
            <Txt style={{ marginTop: 32, color: hero.muted, fontSize: 16 }}>
              {`Niente fascia stavolta: ${TIER_RULES} di chi ha giocato.`}
            </Txt>
          )}
        </>
      ),
    },
  ];
  if (r.friendsCount > 1) {
    const first = r.friendsRank === 1;
    const last = r.friendsRank === r.friendsCount;
    slides.push({
      key: "rank",
      body: (
        <>
          <Kicker>Il tuo posto tra te e i tuoi amici</Kicker>
          <Txt style={{ ...BIG, marginTop: 8, color: "#fff", fontWeight: "800" }}>{`${r.friendsRank}°`}</Txt>
          <Txt style={{ marginTop: 8, color: "rgba(255, 255, 255, 0.8)", fontSize: 18 }}>
            {`su ${r.friendsCount}. ${first ? "👑 Il migliore di tutti." : last ? "💀 Ultimo. Si riparte da zero, per fortuna." : r.friendsRank <= 3 ? "Sul podio!" : ""}`}
          </Txt>
          <Txt style={{ marginTop: 24, color: "rgba(255, 255, 255, 0.6)", fontSize: 14 }}>Questo lo vedi solo tu.</Txt>
        </>
      ),
    });
  }
  if (r.moves > 0) {
    slides.push({
      key: "andamento",
      body: (
        <>
          <Kicker>La tua aura si è mossa</Kicker>
          <Big>{`${r.moves.toLocaleString("it-IT")} ${r.moves === 1 ? "volta" : "volte"}`}</Big>
          <ChartCard points={r.history} />
          <View style={{ marginTop: 16, flexDirection: "row", gap: 8 }}>
            <Tile style={{ flex: 1, padding: 12 }}>
              <Txt style={small}>🚀 Il punto più alto</Txt>
              <AuraNumber value={r.peak} up={hero.upInk} down={hero.downInk} style={{ fontSize: 22 }} />
            </Tile>
            <Tile style={{ flex: 1, padding: 12 }}>
              <Txt style={small}>🕳️ Il punto più basso</Txt>
              <AuraNumber value={r.low} up={hero.upInk} down={hero.downInk} style={{ fontSize: 22 }} />
            </Tile>
          </View>
        </>
      ),
    });
  }
  if (r.bestPost && compareAura(r.bestPost.delta, "0") > 0) slides.push({ key: "best", body: <PostSlide title="Il tuo momento migliore" post={r.bestPost} good /> });
  if (r.worstPost && compareAura(r.worstPost.delta, "0") < 0) slides.push({ key: "worst", body: <PostSlide title="Il momento da dimenticare" post={r.worstPost} good={false} /> });
  if (r.topGiver || r.topReceiver) {
    const person = (p: NonNullable<SeasonRecap["topGiver"]>, label: string) => (
      <Pressable key={label} onPress={() => router.push(`/u/${p.user.id}`)} accessibilityRole="link" style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, backgroundColor: hero.tile, padding: 16 }}>
        <Avatar user={p.user} size={52} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt style={small}>{label}</Txt>
          <Txt numberOfLines={1} style={{ color: "#fff", fontSize: 18, fontWeight: "700" }}>
            <UserName user={p.user} onDark size={18} />
          </Txt>
        </View>
        <AuraNumber value={p.total} up={hero.upInk} down={hero.downInk} style={{ fontSize: 18 }} />
      </Pressable>
    );
    slides.push({
      key: "persone",
      body: (
        <>
          <Kicker>Le persone della tua stagione</Kicker>
          <View style={{ marginTop: 24, gap: 12 }}>
            {r.topGiver ? person(r.topGiver, "Ti ha dato più aura") : null}
            {r.topReceiver ? person(r.topReceiver, "Hai dato più aura a") : null}
          </View>
          {r.given !== "0" ? (
            <View style={{ marginTop: 20, flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 4 }}>
              <Txt style={{ color: "rgba(255, 255, 255, 0.8)", fontSize: 16 }}>In tutto hai dato</Txt>
              <AuraNumber value={r.given} up={hero.upInk} down={hero.downInk} style={{ fontSize: 16 }} />
              <Txt style={{ color: "rgba(255, 255, 255, 0.8)", fontSize: 16 }}>di aura agli altri.</Txt>
            </View>
          ) : null}
        </>
      ),
    });
  }
  if (r.bestDay || r.postsAbout > 0 || r.postsWritten > 0) {
    slides.push({
      key: "numeri",
      body: (
        <>
          <Kicker>In numeri</Kicker>
          <View style={{ marginTop: 24, gap: 12 }}>
            {r.bestDay ? (
              <Tile>
                <Txt style={small}>📅 Il tuo giorno migliore</Txt>
                <Txt style={{ color: "#fff", fontSize: 22, fontWeight: "800" }}>{dayLabel(r.bestDay.date)}</Txt>
                <AuraNumber value={r.bestDay.delta} up={hero.upInk} down={hero.downInk} style={{ fontSize: 16 }} />
              </Tile>
            ) : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Tile style={{ flex: 1 }}>
                <Txt style={{ color: "#fff", fontSize: 28, lineHeight: 32, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{String(r.postsAbout)}</Txt>
                <Txt style={[small, { marginTop: 4 }]}>post su di te</Txt>
              </Tile>
              <Tile style={{ flex: 1 }}>
                <Txt style={{ color: "#fff", fontSize: 28, lineHeight: 32, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{String(r.postsWritten)}</Txt>
                <Txt style={[small, { marginTop: 4 }]}>fatti da te</Txt>
              </Tile>
            </View>
          </View>
        </>
      ),
    });
  }
  return slides;
}

/** Il grafico su una scheda chiara, come nella webapp (i colori del grafico sono pensati per lo sfondo della scheda). */
function ChartCard({ points }: { points: SeasonRecap["history"] }) {
  const c = useColors();
  return (
    <View style={{ marginTop: 20, borderRadius: 16, backgroundColor: c.card, padding: 12 }}>
      <AuraChart points={points} caption="nella stagione" />
    </View>
  );
}

/**
 * /stagione/[id] — il bilancio di fine stagione (dall'app 0.23.0), a schermate come le storie (`Story`): tocca a destra per
 * andare avanti, a sinistra per tornare indietro. Aprirlo toglie il banner dalla Home. Lo vede solo chi l'ha ricevuto.
 */
export default function SeasonRecapScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const recap = useSeasonRecap(id);
  const url = useInviteUrl(useCurrentUser().id);
  const seen = useMarkRecapSeen();
  const marked = useRef(false);

  useEffect(() => {
    if (recap.data && !marked.current) {
      marked.current = true;
      seen.mutate(recap.data.season.id);
    }
  }, [recap.data, seen]);

  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const shell = (children: ReactNode) => (
    <View style={[heroSurface, { flex: 1, borderRadius: 0, padding: 0, paddingTop: insets.top, paddingBottom: insets.bottom }]}>{children}</View>
  );

  if (recap.isPending) return shell(<View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Spinner /></View>);
  if (recap.isError)
    return shell(
      <View style={{ flex: 1, justifyContent: "center", padding: 16, gap: 16 }}>
        <ErrorBox message={recap.error.message} onRetry={() => void recap.refetch()} />
        <Button title="Chiudi" variant="secondary" onPress={close} />
      </View>,
    );

  const r = recap.data;
  const tier = r.tier ? tierInfo(r.tier) : null;
  const slides = buildSlides(r);
  const share = () => {
    const parts = [`${r.season.emoji} ${r.season.name} su AuraTracker: ho chiuso con ${formatFull(r.aura, true)} di aura`];
    if (r.friendsCount > 1) parts.push(`${r.friendsRank}° tra ${r.friendsCount} amici`);
    if (tier) parts.push(`fascia ${tier.emoji} ${tier.label}`);
    const text = `${parts.join(", ")}.`;
    void Share.share(Platform.OS === "ios" ? { message: text, url } : { message: `${text} ${url}`, title: r.season.name }).catch(() => undefined);
  };
  slides.push({
    key: "fine",
    body: (
      <View style={{ alignItems: "center" }}>
        <Txt style={{ fontSize: 64, lineHeight: 74 }}>{tier?.emoji ?? r.season.emoji}</Txt>
        <Big style={{ textAlign: "center" }}>{r.season.name}</Big>
        <FullAura value={r.aura} style={{ marginTop: 12, fontSize: 36, lineHeight: 42, textAlign: "center" }} />
        {tier ? <Txt style={{ marginTop: 4, color: "#fff", fontSize: 18, fontWeight: "700" }}>{tier.label}</Txt> : null}
        {r.friendsCount > 1 ? <Txt style={{ marginTop: 4, color: "rgba(255, 255, 255, 0.8)", fontSize: 16 }}>{`${r.friendsRank}° tra ${r.friendsCount} amici`}</Txt> : null}
        <Txt style={{ marginTop: 24, color: "rgba(255, 255, 255, 0.8)", fontSize: 16, textAlign: "center" }}>La nuova stagione è già cominciata: tutti ripartono da zero.</Txt>
        <View style={{ marginTop: 32, alignSelf: "stretch", gap: 8 }}>
          <Button title="Condividi" onPress={share} />
          <Pressable onPress={close} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 48, borderRadius: 999, backgroundColor: "rgba(255, 255, 255, 0.12)", alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.97 : 1 }] })}>
            <Txt style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>Torna alla Home</Txt>
          </Pressable>
        </View>
      </View>
    ),
  });
  return <Story slides={slides} label={`${r.season.emoji} ${r.season.name}`} closeLabel="Chiudi il bilancio" onClose={close} />;
}
