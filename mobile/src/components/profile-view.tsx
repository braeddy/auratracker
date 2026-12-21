import { formatFull } from "@shared/aura";
import { AURA_PERIODS, auraCharacter, formatDay, historyForPeriod, type AuraPeriod } from "@shared/auraStats";
import { tierInfo } from "@shared/seasons";
import type { Trophy, UserProfile } from "@shared/types";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Animated, Pressable, ScrollView, View } from "react-native";
import { AuraChart } from "./aura-chart";
import { ArchiveIcon, BlockIcon, ChevronRightIcon, FlagIcon, ShieldIcon } from "./icons";
import { QuietButton, ReportSheet } from "./report-sheet";
import { MediaViewer } from "./media-viewer";
import { AuraNumber } from "./post-card";
import { PostGrid } from "./post-grid";
import { showToast } from "./toast";
import { Avatar, Button, EmptyState, ErrorBox, heroSurface, Section, Spinner, Txt } from "./ui";
import { useFeed } from "@common/posts";
import { useFriendAction } from "@common/friends";
import { usePrefs } from "@/lib/prefs";
import { useBlock } from "@common/reports";
import { font, hero, useColors } from "@/theme/colors";
import { UserName } from "./badges";
import { Segmented as SettingsSegmented } from "./settings-ui";
import { formatCompact } from "@/lib/format";

export type ProfileTab = "su" | "scritti" | "aura";

/** Trofei delle stagioni finite (dall'app 0.23.0), come nella webapp: una medaglia per stagione, la più recente prima. */
function Trophies({ trophies }: { trophies: Trophy[] }) {
  if (trophies.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 16 }} contentContainerStyle={{ gap: 8 }} accessibilityLabel="Trofei delle stagioni">
      {trophies.map((t) => {
        const info = tierInfo(t.tier);
        return (
          <View
            key={t.season.id}
            accessible
            accessibilityLabel={`${info.label}, ${t.season.name}, ${formatFull(t.aura, true)}`}
            style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 16, backgroundColor: hero.tile, paddingVertical: 6, paddingLeft: 8, paddingRight: 12 }}
          >
            <Txt style={{ fontSize: 22, lineHeight: 26 }}>{info.emoji}</Txt>
            <View>
              <Txt style={{ fontSize: 14, fontWeight: "700", color: t.tier === "silver" ? "#d4d4d8" : "#fff" }}>{info.label}</Txt>
              <Txt style={{ fontSize: 14, color: hero.muted }}>{`${t.season.emoji} ${t.season.name}`}</Txt>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

/**
 * Il contenuto del profilo, come ProfileView della webapp: il riquadro scuro, poi «Su …», «Fatti da te» (solo nel tuo; era «Scritti» fino alla 0.13.5)
 * e «Aura» (grafico e record). Chi non è amico vede solo il riquadro e «Profilo privato» (dalla webapp 2.14.0).
 */
export function ProfileBody({ p }: { p: UserProfile }) {
  const isMe = p.friendship === "self";
  const first = p.user.displayName.split(" ")[0]!;
  const [tab, setTab] = useState<ProfileTab>("su");
  // «Fatti da te» c'è solo nel tuo profilo
  const shown: ProfileTab = !isMe && tab === "scritti" ? "su" : tab;

  return (
    <>
      <ProfileHero p={p} first={first} onTab={setTab} />
      {!isMe ? <SafetyActions p={p} first={first} /> : null}
      {p.isPrivate ? (
        <PrivateNotice p={p} first={first} />
      ) : (
        <>
          <Segmented
            value={shown}
            onChange={setTab}
            options={[
              { value: "su", label: isMe ? "Su di te" : `Su ${first}` },
              ...(isMe ? [{ value: "scritti" as const, label: "Fatti da te" }] : []),
              { value: "aura", label: "Aura" },
            ]}
          />
          {shown === "aura" ? <AuraTab p={p} isMe={isMe} /> : <PostsTab key={shown} p={p} first={first} by={shown === "su" ? "about" : "author"} />}
        </>
      )}
    </>
  );
}

/** Il riquadro scuro (.hero-surface): foto, nome, aura con la frase, i numeri e, negli altri, l'azione principale. */
function ProfileHero({ p, first, onTab }: { p: UserProfile; first: string; onTab: (t: ProfileTab) => void }) {
  const isMe = p.friendship === "self";
  const friend = useFriendAction();
  // toccando la foto profilo si apre grande, come nella webapp
  const [photoOpen, setPhotoOpen] = useState(false);
  const stat = (n: number, label: string, onPress?: () => void) => {
    const inner = (
      <>
        <Txt style={{ color: "#fff", fontSize: 22, lineHeight: 24, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{n.toLocaleString("it-IT")}</Txt>
        <Txt style={{ color: hero.muted, fontSize: 14 }}>{label}</Txt>
      </>
    );
    const box = { flex: 1, minHeight: 64, borderRadius: 24, backgroundColor: hero.tile, alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 8 } as const;
    return onPress ? (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${n} ${label}`} style={({ pressed }) => [box, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
        {inner}
      </Pressable>
    ) : (
      <View style={box} accessible accessibilityLabel={`${n} ${label}`}>
        {inner}
      </View>
    );
  };
  function act() {
    const accepting = p.friendship === "incoming";
    friend.mutate(
      { userId: p.user.id, action: "add" },
      { onSuccess: () => showToast({ message: accepting ? `Tu e ${first} ora siete amici` : "Richiesta inviata" }), onError: (e) => showToast({ message: e.message }) },
    );
  }

  const avatar = (
    // la cornice della fascia della stagione scorsa (dall'app 0.23.0) prende il posto dell'anello chiaro
    <View style={{ borderRadius: 46, borderWidth: 4, borderColor: p.frame ? tierInfo(p.frame).color : "rgba(255, 255, 255, 0.15)" }}>
      <Avatar user={p.user} size={84} />
    </View>
  );
  return (
    <View style={[heroSurface, { marginBottom: 16 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        {p.user.avatarUrl ? (
          <Pressable onPress={() => setPhotoOpen(true)} accessibilityRole="imagebutton" accessibilityLabel={`Ingrandisci la foto di ${p.user.displayName}`} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.95 : 1 }] })}>
            {avatar}
          </Pressable>
        ) : (
          avatar
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt accessibilityRole="header" style={{ color: "#fff", fontSize: 24, lineHeight: 30, fontWeight: "800", letterSpacing: -0.48 }}>
            <UserName user={p.user} onDark size={24} nudge={0} />
          </Txt>
          <Txt style={{ color: hero.muted }}>
            @{p.user.username}
            {p.friendship === "friends" ? " · amici" : ""}
          </Txt>
          {/* badge degli admin, solo nel profilo (dalla 0.25.0) */}
          {p.admin ? (
            <View style={{ marginTop: 8, alignSelf: "flex-start", height: 28, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 14, paddingHorizontal: 12, backgroundColor: "rgba(255, 255, 255, 0.15)", borderWidth: 1, borderColor: "rgba(255, 255, 255, 0.25)" }}>
              <ShieldIcon size={16} color="#fff" />
              <Txt style={{ color: "#fff", fontSize: 14, fontWeight: "600" }}>Team AuraTracker</Txt>
            </View>
          ) : null}
        </View>
      </View>
      {/* la descrizione scritta dall'utente (dall'app 0.26.0) al posto delle frasi automatiche sull'aura */}
      {p.bio ? (
        <Txt style={{ marginTop: 16, color: "rgba(255, 255, 255, 0.9)", lineHeight: 22 }}>{p.bio}</Txt>
      ) : isMe ? (
        <Pressable onPress={() => router.push("/modifica")} accessibilityRole="button" style={{ marginTop: 12, minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
          <Txt style={{ color: hero.muted, fontSize: 15, fontWeight: "600" }}>＋ Aggiungi una descrizione</Txt>
        </Pressable>
      ) : null}
      {photoOpen && p.user.avatarUrl ? <MediaViewer items={[{ url: p.user.avatarUrl, label: `Foto di ${p.user.displayName}` }]} onClose={() => setPhotoOpen(false)} /> : null}

      <View style={{ marginTop: 20 }}>
        <Txt style={{ color: hero.muted }}>{isMe ? "La tua aura" : `Aura di ${first}`}</Txt>
        <AuraNumber value={p.aura} up={hero.upInk} down={hero.downInk} style={{ marginTop: 4, fontSize: 60, lineHeight: 64, letterSpacing: -2.1 }} />
      </View>

      <Trophies trophies={p.trophies ?? []} />

      <View style={{ marginTop: 20, flexDirection: "row", gap: 8 }}>
        {stat(p.postsAboutCount, "post", p.isPrivate ? undefined : () => onTab("su"))}
        {stat(p.friendsCount, p.friendsCount === 1 ? "amico" : "amici", isMe ? () => router.navigate("/amici") : undefined)}
        {isMe ? stat(p.postsWrittenCount, "fatti da te", () => onTab("scritti")) : null}
      </View>

      {/* «Modifica profilo» qui (dall'app 0.26.0): l'ingranaggio in alto apre le Impostazioni */}
      {isMe ? (
        <Pressable
          onPress={() => router.push("/modifica")}
          accessibilityRole="button"
          style={({ pressed }) => ({
            marginTop: 16,
            minHeight: 44,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.15)",
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.2)",
            transform: [{ scale: pressed ? 0.98 : 1 }],
          })}
        >
          <Txt style={{ fontSize: 15, fontWeight: "600", color: "#fff" }}>Modifica profilo</Txt>
        </Pressable>
      ) : null}

      {!isMe && !p.blockedByMe ? (
        <View style={{ marginTop: 16 }}>
          {p.friendship === "friends" ? <Button title={`Crea un post su ${first}`} onPress={() => router.push(`/nuovo?persona=${p.user.id}`)} style={{ minHeight: 44 }} /> : null}
          {p.friendship === "none" || p.friendship === "incoming" ? (
            <Button title={p.friendship === "incoming" ? `Accetta la richiesta di ${first}` : "Aggiungi agli amici"} loading={friend.isPending} onPress={act} style={{ minHeight: 44 }} />
          ) : null}
          {p.friendship === "outgoing" ? <Txt style={{ textAlign: "center", fontSize: 14, color: hero.muted }}>Richiesta di amicizia inviata</Txt> : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Segnala e blocca (dalla 0.11.0, come la webapp 2.16.0), sotto il riquadro scuro nel profilo degli altri:
 * gli store li chiedono per le app con contenuti degli utenti. Bloccare toglie l'amicizia; chi è bloccato non riceve avvisi.
 */
function SafetyActions({ p, first }: { p: UserProfile; first: string }) {
  const [reporting, setReporting] = useState(false);
  const block = useBlock();
  const run = (on: boolean) =>
    block.mutate(
      { userId: p.user.id, block: on },
      { onSuccess: () => showToast({ message: on ? `Hai bloccato ${first}.` : `Hai sbloccato ${first}.` }), onError: (e) => showToast({ message: e.message }) },
    );
  function askBlock() {
    Alert.alert(
      `Bloccare ${p.user.displayName}?`,
      `${p.friendship === "friends" ? "Non sarete più amici. " : ""}${first} non vedrà i tuoi post e il tuo profilo, non potrà commentare né chiederti l'amicizia, e tu non vedrai i suoi. Non riceve nessun avviso.`,
      [
        { text: "Annulla", style: "cancel" },
        { text: "Blocca", style: "destructive", onPress: () => run(true) },
      ],
    );
  }
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", gap: 4, marginTop: -4, marginBottom: 12 }}>
      <QuietButton label="Segnala" icon={(color) => <FlagIcon size={20} color={color} />} onPress={() => setReporting(true)} />
      <QuietButton
        label={p.blockedByMe ? "Sblocca" : "Blocca"}
        icon={(color) => <BlockIcon size={20} color={color} />}
        disabled={block.isPending}
        onPress={() => (p.blockedByMe ? run(false) : askBlock())}
      />
      <ReportSheet target={reporting ? { kind: "user", id: p.user.id, name: p.user.displayName } : null} onClose={() => setReporting(false)} />
    </View>
  );
}

/** Profilo privato: il pulsante per l'amicizia sta già nel riquadro scuro. */
function PrivateNotice({ p, first }: { p: UserProfile; first: string }) {
  if (p.blockedByMe)
    return (
      <EmptyState emoji="🚫" title={`Hai bloccato ${first}`}>
        {`${first} non vede i tuoi post e il tuo profilo, non può commentare né chiederti l'amicizia. Non riceve nessun avviso.`}
      </EmptyState>
    );
  const why =
    p.friendship === "outgoing"
      ? `Hai chiesto l'amicizia a ${first}: quando accetta vedi i post su ${first} e l'andamento della sua aura.`
      : p.friendship === "incoming"
        ? `Accetta la richiesta di ${first} per vedere i post su ${first} e l'andamento della sua aura.`
        : `Diventa amico di ${first} per vedere i post su ${first} e l'andamento della sua aura.`;
  return (
    <EmptyState emoji="🔒" title="Profilo privato">
      {why}
    </EmptyState>
  );
}

/**
 * Selettore a segmenti con la pillola bianca (Segmented della webapp). La pillola scivola da una scheda all'altra
 * con la stessa molla della barra in basso (`tab-bar.tsx`); con «Riduci animazioni» salta.
 */
function Segmented({ value, onChange, options }: { value: ProfileTab; onChange: (t: ProfileTab) => void; options: Array<{ value: ProfileTab; label: string }> }) {
  const c = useColors();
  const { reduceMotion } = usePrefs();
  const active = Math.max(0, options.findIndex((o) => o.value === value));
  const [width, setWidth] = useState(0);
  const slide = useRef(new Animated.Value(active)).current;
  useEffect(() => {
    if (reduceMotion) slide.setValue(active);
    else Animated.spring(slide, { toValue: active, useNativeDriver: true, damping: 18, stiffness: 180, mass: 0.9 }).start();
  }, [active, slide, reduceMotion]);
  const slot = width / options.length;
  return (
    <View accessibilityRole="radiogroup" style={{ borderRadius: 999, backgroundColor: c.inkSoft, padding: 4, marginBottom: 16 }}>
      <View style={{ flexDirection: "row" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              width: slot,
              borderRadius: 999,
              backgroundColor: c.scheme === "dark" ? "#403c4b" : "#ffffff",
              boxShadow: "0 1px 2px rgba(0, 0, 0, 0.1), 0 4px 12px -4px rgba(0, 0, 0, 0.16)",
              transform: [{ translateX: Animated.multiply(slide, slot) }],
            }}
          />
        ) : null}
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={{ flex: 1, minHeight: 40, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 }}
            >
              <Txt numberOfLines={1} style={[font, { fontWeight: "600", color: on ? c.ink : c.muted }]}>
                {o.label}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** I post su di lui (o fatti da te), a griglia; sotto i tuoi il link agli archiviati (dalla 0.14.0). */
function PostsTab({ p, first, by }: { p: UserProfile; first: string; by: "about" | "author" }) {
  const isMe = p.friendship === "self";
  const feed = useFeed(by === "about" ? { user: p.user.id } : { author: p.user.id });
  const posts = feed.data?.pages.flatMap((pg) => pg.items) ?? [];
  if (feed.isPending)
    return (
      <View style={{ alignItems: "center", paddingVertical: 40 }}>
        <Spinner />
      </View>
    );
  if (feed.isError) return <ErrorBox message={feed.error.message} onRetry={() => void feed.refetch()} />;
  // sotto «Fatti da te» la strada per i tuoi archiviati (dalla 0.14.0), anche se la lista è vuota
  const archived = isMe && by === "author" ? <ArchivedLink /> : null;
  if (posts.length === 0)
    return by === "author" ? (
      <>
        <EmptyState emoji="✍️" title="Non hai ancora fatto post">
          Tocca + quando un amico fa qualcosa di epico (o di imbarazzante).
        </EmptyState>
        {archived}
      </>
    ) : isMe ? (
      <EmptyState emoji="🫥" title="Ancora nessun post su di te">
        Quando un amico scrive qualcosa su di te, lo trovi qui.
      </EmptyState>
    ) : (
      <EmptyState emoji="🫙" title={`Ancora nessun post su ${first}`}>
        {`Scrivine uno tu: tocca «Crea un post su ${first}».`}
      </EmptyState>
    );
  return (
    <>
      <PostGrid posts={posts} by={by} />
      {feed.hasNextPage ? (
        <Button variant="secondary" title="Mostra altri" loading={feed.isFetchingNextPage} onPress={() => void feed.fetchNextPage()} style={{ marginTop: 16 }} />
      ) : null}
      {archived}
    </>
  );
}

/** Riga «Archiviati» sotto i post fatti da te (dalla 0.14.0, come nella webapp): apre i post che vedi solo tu. */
function ArchivedLink() {
  const c = useColors();
  return (
    <Pressable
      onPress={() => router.push("/archiviati")}
      accessibilityRole="link"
      style={({ pressed }) => ({
        marginTop: 16,
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 16,
        backgroundColor: pressed ? c.fill : c.card,
      })}
    >
      <ArchiveIcon size={20} color={c.muted} />
      <Txt style={{ flex: 1, fontWeight: "600" }}>Archiviati</Txt>
      <ChevronRightIcon size={20} color={c.muted} />
    </Pressable>
  );
}

/**
 * La scheda Aura (AuraTab della webapp): grafico interattivo con il periodo, il carattere dell'aura
 * (calcolato in @shared/auraStats), le persone (fan per tutti, nemesi solo sul proprio profilo) e i record.
 */
function AuraTab({ p, isMe }: { p: UserProfile; isMe: boolean }) {
  const c = useColors();
  const [period, setPeriod] = useState<AuraPeriod>("season");
  const now = useMemo(() => Date.now(), [p.history]);
  const shown = useMemo(() => historyForPeriod(p.history, period, now), [p.history, period, now]);
  const caption = AURA_PERIODS.find((x) => x.value === period)!.caption;
  const ch = useMemo(() => auraCharacter(p.history), [p.history]);
  const people = p.people;
  const records = [
    { label: "Miglior guadagno", icon: "🚀", rec: p.bestGain },
    { label: "Peggior perdita", icon: "💀", rec: p.worstLoss },
  ];
  const tiles = [
    { icon: "🏔️", label: "Picco", value: ch.peak ? formatCompact(ch.peak.total) : null, sub: ch.peak ? formatDay(ch.peak.t) : null },
    { icon: "🕳️", label: "Punto più basso", value: ch.low ? formatCompact(ch.low.total) : null, sub: ch.low ? formatDay(ch.low.t) : null },
    { icon: "🎢", label: "Discesa più grande", value: ch.maxDrop !== "0" ? formatCompact(`-${ch.maxDrop}`) : null, sub: null },
    { icon: "🔄", label: "Rimonta più grande", value: ch.comeback !== "0" ? formatCompact(ch.comeback, true) : null, sub: null },
  ];
  return (
    <>
      <Section title="Aura nel tempo">
        <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
          <AuraChart points={shown} caption={caption} />
        </View>
        {p.history.length >= 2 ? (
          <SettingsSegmented
            value={period}
            onChange={setPeriod}
            options={AURA_PERIODS.map((x) => ({ value: x.value, label: x.label }))}
            label="Periodo del grafico"
            style={{ marginTop: 12 }}
          />
        ) : null}
      </Section>
      {ch.moves > 0 ? (
        <Section title="Carattere">
          <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.brandSoft, alignItems: "center", justifyContent: "center" }}>
              <Txt style={{ fontSize: 28 }}>{ch.label.emoji}</Txt>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt style={[font, { fontSize: 18, fontWeight: "700" }]}>{ch.label.title}</Txt>
              <Txt style={{ color: c.muted }}>{ch.label.text}</Txt>
            </View>
          </View>
          <View style={{ marginTop: 12, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
              <Txt style={{ fontWeight: "600" }}>Bilancio</Txt>
              <Txt style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>{ch.positiveShare}% buone vibes</Txt>
            </View>
            <View style={{ marginTop: 10, height: 10, borderRadius: 5, overflow: "hidden", flexDirection: "row", backgroundColor: c.down }}>
              <View style={{ width: `${ch.positiveShare}%`, backgroundColor: c.up }} />
            </View>
            <Txt style={{ marginTop: 8, fontSize: 14, color: c.muted, fontVariant: ["tabular-nums"] }}>
              {ch.ups} in su · {ch.downs} in giù
            </Txt>
          </View>
          <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {tiles.map((t) => (
              <View key={t.label} style={{ flexBasis: "47%", flexGrow: 1, borderRadius: 16, backgroundColor: c.card, padding: 14 }}>
                <Txt style={{ fontSize: 22 }}>{t.icon}</Txt>
                <Txt style={{ marginTop: 4, fontSize: 14, color: c.muted }}>{t.label}</Txt>
                <Txt style={[font, { fontSize: 20, fontWeight: "800", fontVariant: ["tabular-nums"] }]}>{t.value ?? "—"}</Txt>
                {t.sub ? <Txt style={{ fontSize: 13, color: c.muted }}>{t.sub}</Txt> : null}
              </View>
            ))}
          </View>
        </Section>
      ) : null}
      {people ? (
        <Section title="Persone">
          <View style={{ borderRadius: 16, backgroundColor: c.card, overflow: "hidden" }}>
            <PersonRow icon="💜" label="Fan numero uno" person={people.fan} empty="ancora nessuno" />
            {isMe ? <PersonRow icon="😈" label="La tua nemesi" person={people.nemesis ?? null} empty="nessuna, per ora" border /> : null}
            <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.line }}>
              <Txt style={{ width: 32, textAlign: "center", fontSize: 22 }}>👥</Txt>
              <Txt style={{ flex: 1, minWidth: 0, fontWeight: "600" }}>{isMe ? "Ti hanno dato aura" : "Gli hanno dato aura"}</Txt>
              <Txt style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                {people.givers} {people.givers === 1 ? "persona" : "persone"}
              </Txt>
            </View>
          </View>
          {isMe ? <Txt style={{ marginTop: 8, fontSize: 13, color: c.muted }}>La nemesi la vedi solo tu.</Txt> : null}
        </Section>
      ) : null}
      <Section title="Record">
        <View style={{ borderRadius: 16, backgroundColor: c.card, overflow: "hidden" }}>
          {records.map(({ label, icon, rec }, i) => {
            const row = (
              <>
                <Txt style={{ width: 32, textAlign: "center", fontSize: 22 }}>{icon}</Txt>
                <Txt style={{ flex: 1, minWidth: 0, fontWeight: "600" }}>{label}</Txt>
                {rec ? <AuraNumber value={rec.delta} style={{ fontSize: 18 }} /> : <Txt style={{ color: c.muted }}>ancora nessuno</Txt>}
                {rec ? <ChevronRightIcon size={20} color={c.muted} /> : null}
              </>
            );
            const style = { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: c.line } as const;
            return rec ? (
              <Pressable key={label} onPress={() => router.push(`/p/${rec.postId}`)} accessibilityRole="link" style={({ pressed }) => [style, pressed && { backgroundColor: c.fill }]}>
                {row}
              </Pressable>
            ) : (
              <View key={label} style={style}>
                {row}
              </View>
            );
          })}
        </View>
      </Section>
    </>
  );
}

/** Una persona della sezione «Persone»: chi ti ha dato più aura (o più aura negativa), con il totale. */
function PersonRow({ icon, label, person, empty, border }: { icon: string; label: string; person: { user: UserProfile["user"]; total: string } | null; empty: string; border?: boolean }) {
  const c = useColors();
  const style = { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: border ? 1 : 0, borderTopColor: c.line } as const;
  const body = (
    <>
      <Txt style={{ width: 32, textAlign: "center", fontSize: 22 }}>{icon}</Txt>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt style={{ fontWeight: "600" }}>{label}</Txt>
        <Txt numberOfLines={1} style={{ fontSize: 14, color: c.muted }}>{person ? <UserName user={person.user} size={14} /> : empty}</Txt>
      </View>
      {person ? <Avatar user={person.user} size={32} /> : null}
      {person ? <AuraNumber value={person.total} style={{ fontSize: 16 }} /> : null}
    </>
  );
  return person ? (
    <Pressable onPress={() => router.push(`/u/${person.user.id}`)} accessibilityRole="link" style={({ pressed }) => [style, pressed && { backgroundColor: c.fill }]}>
      {body}
    </Pressable>
  ) : (
    <View style={style}>{body}</View>
  );
}
