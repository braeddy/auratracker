import { formatFull } from "@shared/aura";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Modal, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCurrentUser } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import { clearTutorialPending, isTutorialPending, onTutorialOpen } from "@/lib/tutorial";
import { useColors, type Palette } from "@/theme/colors";
import { BellIcon, CloseIcon, ImageIcon, PlusIcon, SearchIcon } from "./icons";
import { Avatar, Button, Glass, Txt, Wordmark } from "./ui";

/**
 * Il tutorial a schede, come Tutorial.tsx della webapp: si apre da solo la prima volta dopo la registrazione e si
 * riapre da «Modifica profilo» → «Come funziona». Le illustrazioni sono piccole schermate finte disegnate con i
 * componenti dell'app. Va montato una volta sola, dove c'è l'utente collegato.
 */
export function TutorialHost() {
  const me = useCurrentUser();
  const [open, setOpen] = useState(() => isTutorialPending(me.id));
  useEffect(() => onTutorialOpen(() => setOpen(true)), []);
  const close = useCallback(() => {
    clearTutorialPending(me.id);
    setOpen(false);
  }, [me.id]);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      {open ? <Tutorial firstName={me.displayName.split(" ")[0]!} onClose={close} /> : null}
    </Modal>
  );
}

/* ───────────── Persone ed esempi finti ───────────── */

const giulia = { id: "demo-giulia", displayName: "Giulia", avatarUrl: null };
const luca = { id: "demo-luca", displayName: "Luca", avatarUrl: null };
const sara = { id: "demo-sara", displayName: "Sara", avatarUrl: null };
const marco = { id: "demo-marco", displayName: "Marco", avatarUrl: null };

const tone = (c: Palette, v: bigint) => (v > 0n ? c.upInk : v < 0n ? c.downInk : c.muted);
const toneSoft = (c: Palette, v: bigint) => (v > 0n ? c.upSoft : v < 0n ? c.downSoft : c.fillStrong);

function Signed({ value, size = 16 }: { value: bigint; size?: number }) {
  const c = useColors();
  return <Txt style={{ fontSize: size, fontWeight: "800", fontVariant: ["tabular-nums"], color: tone(c, value) }}>{formatFull(value, true)}</Txt>;
}

function Pill({ value, style }: { value: bigint; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[{ position: "absolute", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: toneSoft(c, value), boxShadow: "0 1px 2px rgba(0,0,0,0.08)" }, style]}>
      <Txt style={{ fontSize: 14, fontWeight: "800", fontVariant: ["tabular-nums"], color: tone(c, value) }}>{formatFull(value, true)}</Txt>
    </View>
  );
}

/** Il riquadro colorato dove sta l'illustrazione. */
function Frame({ children, end = false }: { children: ReactNode; end?: boolean }) {
  const c = useColors();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height: 256, overflow: "hidden", borderRadius: 24, backgroundColor: c.brandSoft, padding: 16, alignItems: "center", justifyContent: end ? "flex-end" : "center" }}
    >
      {children}
    </View>
  );
}

function useCard(): ViewStyle {
  const c = useColors();
  return { borderRadius: 16, backgroundColor: c.card, boxShadow: "0 8px 24px -12px rgba(0,0,0,0.35)" };
}

function WelcomeArt() {
  const c = useColors();
  const card = useCard();
  return (
    <Frame>
      <View style={{ alignItems: "center", gap: 12 }}>
        <Wordmark size={34} />
        <View style={[card, { paddingHorizontal: 20, paddingVertical: 12, alignItems: "center" }]}>
          <Txt style={{ fontSize: 14, fontWeight: "600", color: c.muted }}>La tua aura</Txt>
          <Txt style={{ fontSize: 40, lineHeight: 44, fontWeight: "800" }}>0</Txt>
        </View>
      </View>
      <Pill value={1000n} style={{ top: 24, left: 20, transform: [{ rotate: "-6deg" }] }} />
      <Pill value={-650n} style={{ right: 24, bottom: 32, transform: [{ rotate: "6deg" }] }} />
      <Pill value={150n} style={{ top: 40, right: 28, transform: [{ rotate: "3deg" }] }} />
      <Txt style={{ position: "absolute", bottom: 28, left: 32, fontSize: 28 }}>✨</Txt>
    </Frame>
  );
}

function PersonRow({ user, at, chip, on }: { user: typeof giulia; at: string; chip: string; on: boolean }) {
  const c = useColors();
  return (
    <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Avatar user={user} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt style={{ fontWeight: "600" }}>{user.displayName}</Txt>
        <Txt style={{ fontSize: 14, color: c.muted }}>{at}</Txt>
      </View>
      <View style={{ borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: on ? c.brand : c.fill }}>
        <Txt style={{ fontSize: 14, fontWeight: "600", color: on ? "#fff" : c.muted }}>{chip}</Txt>
      </View>
    </View>
  );
}

function FriendsArt() {
  const c = useColors();
  const card = useCard();
  return (
    <Frame>
      <View style={[card, { width: "100%", maxWidth: 288, padding: 12 }]}>
        <View style={{ height: 44, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, backgroundColor: c.fill, paddingHorizontal: 12 }}>
          <SearchIcon size={20} color={c.muted} />
          <Txt>@giulia</Txt>
          <View style={{ width: 2, height: 20, backgroundColor: c.brand }} />
        </View>
        <PersonRow user={giulia} at="@giulia" chip="Aggiungi" on />
        <PersonRow user={luca} at="@luca" chip="Inviata" on={false} />
      </View>
    </Frame>
  );
}

function PostArt() {
  const c = useColors();
  const card = useCard();
  return (
    <Frame>
      <View style={[card, { width: "100%", maxWidth: 288, padding: 12 }]}>
        <Txt style={{ fontSize: 14, fontWeight: "600", color: c.muted }}>Su chi?</Txt>
        <View style={{ marginTop: 6, flexDirection: "row", gap: 6 }}>
          {[
            { u: null, label: "Io" },
            { u: giulia, label: "Giulia" },
            { u: luca, label: "Luca" },
          ].map(({ u, label }) => (
            <View key={label} style={{ height: 36, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 12, backgroundColor: u === giulia ? c.brand : c.fill }}>
              {u ? <Avatar user={u} size={22} /> : null}
              <Txt style={{ fontSize: 14, fontWeight: "600", color: u === giulia ? "#fff" : c.ink }}>{label}</Txt>
            </View>
          ))}
        </View>
        <View style={{ marginTop: 12, borderRadius: 12, backgroundColor: c.fill, padding: 10 }}>
          <Txt style={{ fontSize: 14, lineHeight: 19 }}>Ha cantato al karaoke e ha preso tutte le note alte 🎤</Txt>
        </View>
        <View style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.fill, alignItems: "center", justifyContent: "center" }}>
            <ImageIcon size={20} color={c.muted} />
          </View>
          <Txt style={{ fontSize: 14, color: c.muted }}>Foto o video, se vuoi</Txt>
        </View>
      </View>
      <View style={{ position: "absolute", right: 16, bottom: 16, width: 56, height: 56, borderRadius: 28, backgroundColor: c.brand, alignItems: "center", justifyContent: "center", boxShadow: "0 10px 15px -3px rgba(0,0,0,0.2)" }}>
        <PlusIcon size={28} color="#fff" strokeWidth={2.6} />
      </View>
    </Frame>
  );
}

function AuraArt() {
  const c = useColors();
  const card = useCard();
  const gifts = [
    { who: marco, aura: 1000n },
    { who: sara, aura: 800n },
    { who: luca, aura: -150n },
  ];
  const total = gifts.reduce((s, g) => s + g.aura, 0n);
  const digits: Array<{ label: string; bg: string; color: string; on?: boolean }> = [
    { label: "−1K", bg: c.downSoft, color: c.downInk },
    { label: "−100", bg: c.downSoft, color: c.downInk },
    { label: "+100", bg: c.up, color: "#fff", on: true },
    { label: "+1K", bg: c.upSoft, color: c.upInk },
  ];
  return (
    <Frame>
      <View style={[card, { width: "100%", maxWidth: 288, padding: 12 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Avatar user={giulia} size={36} />
          <Txt style={{ flex: 1, minWidth: 0, fontSize: 14 }}>
            <Txt style={{ fontSize: 14, fontWeight: "600" }}>Marco</Txt>
            <Txt style={{ fontSize: 14, color: c.muted }}> su </Txt>
            <Txt style={{ fontSize: 14, fontWeight: "600" }}>Giulia</Txt>
          </Txt>
          <Signed value={total} size={18} />
        </View>
        <View style={{ marginTop: 10, flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
          {gifts.map((g) => (
            <View key={g.who.id} style={{ height: 32, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: c.inkSoft, paddingLeft: 4, paddingRight: 10 }}>
              <Avatar user={g.who} size={24} />
              <Txt style={{ fontSize: 12, fontWeight: "600" }}>{g.who.displayName}</Txt>
              <Signed value={g.aura} size={12} />
            </View>
          ))}
        </View>
        <View style={{ marginTop: 12, flexDirection: "row", gap: 6 }}>
          {digits.map((d) => (
            <View key={d.label} style={{ flex: 1, borderRadius: 999, paddingVertical: 6, alignItems: "center", backgroundColor: d.bg, boxShadow: d.on ? `0 0 0 2px ${c.card}, 0 0 0 4px ${c.up}` : undefined }}>
              <Txt style={{ fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"], color: d.color }}>{d.label}</Txt>
            </View>
          ))}
        </View>
      </View>
    </Frame>
  );
}

const tiles: Array<{ bg: string | null; aura: bigint; text?: string }> = [
  { bg: "linear-gradient(135deg, #ff8a5b, #8f3fd1)", aura: 800n },
  { bg: null, aura: -300n, text: "Arrivo in 5 minuti…" },
  { bg: "linear-gradient(135deg, #22b07d, #e5d34a)", aura: 1000n },
  { bg: null, aura: 250n, text: "Cornetti per tutti" },
  { bg: "linear-gradient(135deg, #3b6fe0, #c9d6ff)", aura: -1000n },
  { bg: "linear-gradient(135deg, #f25c8a, #ffc46b)", aura: 120n },
];

function ProfileArt() {
  const c = useColors();
  const card = useCard();
  return (
    <Frame>
      <View style={[card, { width: "100%", maxWidth: 224, padding: 10 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar user={sara} size={36} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt style={{ fontWeight: "600" }}>Sara</Txt>
            <Signed value={1870n} size={18} />
          </View>
        </View>
        <View style={{ marginTop: 10, flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
          {tiles.map((t, i) => {
            const abs = t.aura < 0n ? -t.aura : t.aura;
            return (
              <View key={i} style={{ width: "31.8%", aspectRatio: 1, backgroundColor: c.fill, experimental_backgroundImage: t.bg ?? undefined }}>
                {t.text ? <Txt style={{ padding: 6, fontSize: 10, lineHeight: 12, fontWeight: "500" }}>{t.text}</Txt> : null}
                <View style={{ position: "absolute", left: 4, bottom: 4, borderRadius: 999, paddingHorizontal: 6, backgroundColor: toneSoft(c, t.aura) }}>
                  <Txt style={{ fontSize: 10, fontWeight: "800", fontVariant: ["tabular-nums"], color: tone(c, t.aura) }}>
                    {t.aura > 0n ? "+" : "−"}
                    {abs >= 1000n ? "1K" : String(abs)}
                  </Txt>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </Frame>
  );
}

function RankingArt() {
  const c = useColors();
  const card = useCard();
  const podium = [
    { who: luca, place: "🥈", h: 64, aura: 9180n },
    { who: giulia, place: "🥇", h: 96, aura: 12450n },
    { who: sara, place: "🥉", h: 44, aura: 4020n },
  ];
  return (
    <Frame end>
      <View style={{ width: "100%", maxWidth: 288, flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 8 }}>
        {podium.map((p) => (
          <View key={p.who.id} style={{ flex: 1, alignItems: "center", gap: 6 }}>
            <View style={{ borderRadius: 999, boxShadow: `0 0 0 4px ${c.card}` }}>
              <Avatar user={p.who} size={p.place === "🥇" ? 52 : 42} />
            </View>
            <Txt style={{ fontSize: 14, fontWeight: "600" }}>{p.who.displayName}</Txt>
            <Signed value={p.aura} size={14} />
            <View style={[card, { width: "100%", height: p.h, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, alignItems: "center", justifyContent: "center" }]}>
              <Txt style={{ fontSize: 24 }}>{p.place}</Txt>
            </View>
          </View>
        ))}
      </View>
    </Frame>
  );
}

function AppArt() {
  const c = useColors();
  const card = useCard();
  return (
    <Frame>
      <View style={{ width: "100%", maxWidth: 288, gap: 10 }}>
        <View style={[card, { flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }]}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.fill, alignItems: "center", justifyContent: "center" }}>
            <BellIcon size={20} color={c.ink} />
            <View style={{ position: "absolute", top: -4, right: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: c.bad, alignItems: "center", justifyContent: "center" }}>
              <Txt style={{ fontSize: 11, fontWeight: "700", color: "#fff" }}>3</Txt>
            </View>
          </View>
          <Txt style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19 }}>
            <Txt style={{ fontSize: 14, fontWeight: "600" }}>Marco</Txt> ha scritto un post su di te
          </Txt>
        </View>
        <View style={[card, { flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }]}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.fill, alignItems: "center", justifyContent: "center" }}>
            <Txt style={{ fontSize: 18 }}>🔗</Txt>
          </View>
          <Txt style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19 }}>
            Amici → <Txt style={{ fontSize: 14, fontWeight: "600" }}>Condividi il link dell'app</Txt>
          </Txt>
        </View>
      </View>
    </Frame>
  );
}

type Step = { art: ReactNode; title: string; text: string };

/** Gli stessi testi della webapp; l'ultima scheda parla dell'app invece che della schermata Home. */
function steps(firstName: string): Step[] {
  return [
    {
      art: <WelcomeArt />,
      title: `Ciao, ${firstName}! 👋`,
      text: "Su AuraTracker gli amici si danno aura per quello che combinano: le cose epiche ne fanno guadagnare, quelle imbarazzanti ne fanno perdere. Si parte tutti da 0.",
    },
    {
      art: <FriendsArt />,
      title: "Aggiungi i tuoi amici",
      text: "In «Amici» cerchi le persone per nome o @username e mandi la richiesta. Quando accettano vedete i post l'uno dell'altra.",
    },
    {
      art: <PostArt />,
      title: "Racconta cosa è successo",
      text: "Tocca il «+», scegli l'amico (o «Io»), scrivi il fatto, aggiungi una foto o un video, o entrambi. Poi scegli quanta aura dargli.",
    },
    {
      art: <AuraArt />,
      title: "Dai aura ai post",
      text: "Sui post dei tuoi amici puoi aggiungere da −1.000 a +1.000 aura, una volta a testa: puoi cambiarla o toglierla quando vuoi. Su di te non puoi darne.",
    },
    {
      art: <ProfileArt />,
      title: "Il tuo profilo",
      text: "In «Profilo» trovi la tua aura, i post su di te e quelli che hai scritto, in una griglia. Nella scheda «Aura» c'è l'andamento con i tuoi record.",
    },
    {
      art: <RankingArt />,
      title: "La classifica",
      text: "In «Classifica» ci sei tu con tutti i tuoi amici, in ordine di aura, con il podio e l'andamento della settimana. Chi sale in cima?",
    },
    {
      art: <AppArt />,
      title: "Non perderti niente",
      text: "La campanella ti avvisa quando scrivono su di te o ti danno aura. E se i tuoi amici non ci sono ancora, in «Amici» puoi mandargli il link dell'app.",
    },
  ];
}

function Tutorial({ firstName, onClose }: { firstName: string; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = usePrefs();
  const list = steps(firstName);
  const [i, setI] = useState(0);
  const last = i === list.length - 1;
  const step = list[i]!;
  const next = () => (last ? onClose() : setI((n) => n + 1));
  const prev = () => setI((n) => Math.max(0, n - 1));
  const touch = useRef<{ x: number; y: number } | null>(null);
  const rise = useRef(new Animated.Value(1)).current;

  // ogni scheda entra salendo un poco (animate-rise-in della webapp)
  useEffect(() => {
    if (reduceMotion) return;
    rise.setValue(0);
    Animated.spring(rise, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 6 }).start();
  }, [i, rise, reduceMotion]);

  return (
    <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)", padding: 12, paddingBottom: Math.max(12, insets.bottom) }}>
      <Pressable style={{ position: "absolute", inset: 0 }} onPress={onClose} accessibilityLabel="Chiudi il tutorial" />
      <Glass strong radius={32} style={{ width: "100%", maxWidth: 448, alignSelf: "center" }}>
        <View
          accessibilityViewIsModal
          style={{ padding: 16 }}
          onTouchStart={(e) => (touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
          onTouchEnd={(e) => {
            const t = touch.current;
            touch.current = null;
            if (!t) return;
            const dx = e.nativeEvent.pageX - t.x;
            const dy = e.nativeEvent.pageY - t.y;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? next : prev)();
          }}
        >
          <View style={{ marginBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Txt accessibilityLiveRegion="polite" style={{ paddingLeft: 4, fontSize: 14, fontWeight: "600", color: c.muted }}>
              {i + 1} di {list.length}
            </Txt>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Chiudi il tutorial"
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.fill : undefined })}
            >
              <CloseIcon size={20} color={c.muted} />
            </Pressable>
          </View>

          <Animated.View style={{ opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
            {step.art}
            <Txt accessibilityRole="header" style={{ marginTop: 20, paddingHorizontal: 4, fontSize: 22, lineHeight: 27, fontWeight: "800", letterSpacing: -0.4 }}>
              {step.title}
            </Txt>
            <Txt style={{ marginTop: 8, minHeight: 104, paddingHorizontal: 4, lineHeight: 26, color: c.muted }}>{step.text}</Txt>
          </Animated.View>

          <View accessibilityRole="tablist" accessibilityLabel="Schede del tutorial" style={{ marginTop: 12, flexDirection: "row", justifyContent: "center", gap: 6 }}>
            {list.map((s, n) => (
              <Pressable
                key={s.title}
                onPress={() => setI(n)}
                accessibilityRole="tab"
                accessibilityState={{ selected: n === i }}
                accessibilityLabel={`Scheda ${n + 1}: ${s.title}`}
                hitSlop={8}
                style={{ height: 24, justifyContent: "center", paddingHorizontal: 2 }}
              >
                <View style={{ height: 8, width: n === i ? 24 : 8, borderRadius: 4, backgroundColor: n === i ? c.brand : c.fillStrong }} />
              </Pressable>
            ))}
          </View>

          <View style={{ marginTop: 16, flexDirection: "row", gap: 8 }}>
            <Button title={i > 0 ? "Indietro" : "Salta"} variant="secondary" onPress={i > 0 ? prev : onClose} style={{ flex: 1 }} />
            <Button title={last ? "Inizia" : "Avanti"} onPress={next} style={{ flex: 1 }} />
          </View>
        </View>
      </Glass>
    </View>
  );
}
