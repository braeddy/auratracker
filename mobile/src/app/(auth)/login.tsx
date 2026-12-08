import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar, glassTint, Txt, Wordmark } from "@/components/ui";
import { useColors } from "@/theme/colors";

/** Due post finti, come quelli della landing della webapp: aggiunte entro ±1.000. */
const SAMPLES = [
  { id: "giulia", name: "Giulia", text: "Ha portato la torta per tutto l'ufficio senza che nessuno glielo chiedesse.", aura: 1000, label: "+1.000", tilt: "-3deg" },
  { id: "luca", name: "Luca", text: "Ha messo l'ananas sulla pizza. Davanti a un napoletano.", aura: -900, label: "−900", tilt: "2.5deg" },
] as const;

/**
 * La prima schermata di chi non ha fatto l'accesso: nome, frase, due post di esempio e i modi per entrare:
 * «Accedi» apre il modulo (`/accedi`), «Registrati» la registrazione.
 * «Continua con Apple» e «Continua con Google» c'erano dalla 0.4.2 ma non facevano nulla: tolti nella 0.12.2 (Apple scarta
 * le app con pulsanti che non funzionano). `AppleLogo` e `GoogleLogo` restano in `icons.tsx` per quando si faranno davvero.
 */
export default function WelcomeScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 16, paddingBottom: Math.max(16, insets.bottom), paddingHorizontal: 20 }}>
      {/* marchio */}
      <View style={{ alignItems: "center", marginTop: 12 }}>
        <Image source={require("../../../assets/images/icon.png")} style={{ width: 72, height: 72, borderRadius: 20, marginBottom: 14 }} accessibilityIgnoresInvertColors />
        <Wordmark size={40} />
        <Txt style={{ marginTop: 6, fontSize: 17, color: c.muted, textAlign: "center" }}>Il gioco dell'aura tra amici.</Txt>
      </View>

      {/* due post di esempio, appoggiati un po' storti */}
      <View style={{ flex: 1, justifyContent: "center", gap: 14, paddingVertical: 16 }} accessible accessibilityLabel="Esempi di post: Giulia più mille di aura, Luca meno novecento">
        {SAMPLES.map((s) => (
          <View
            key={s.id}
            style={{
              transform: [{ rotate: s.tilt }],
              marginHorizontal: 8,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              borderRadius: 24,
              backgroundColor: c.card,
              padding: 14,
              boxShadow: "0 10px 28px -12px rgba(28, 20, 60, 0.35), 0 2px 6px -2px rgba(28, 20, 60, 0.1)",
            }}
          >
            <Avatar user={{ id: s.id, displayName: s.name, avatarUrl: null }} size={44} />
            <View style={{ flex: 1 }}>
              <Txt style={{ fontSize: 15, fontWeight: "700" }}>{s.name}</Txt>
              <Txt numberOfLines={2} style={{ fontSize: 14, color: c.muted, marginTop: 1 }}>
                {s.text}
              </Txt>
            </View>
            <View style={{ borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: s.aura > 0 ? c.upSoft : c.downSoft }}>
              <Txt style={{ fontSize: 17, fontWeight: "800", color: s.aura > 0 ? c.upInk : c.downInk, fontVariant: ["tabular-nums"] }}>{s.label}</Txt>
            </View>
          </View>
        ))}
        <Txt style={{ textAlign: "center", fontSize: 15, color: c.muted, marginTop: 8, paddingHorizontal: 12 }}>
          Racconta cosa hanno fatto i tuoi amici e dai (o togli) aura. Chi ne ha di più?
        </Txt>
      </View>

      {/* i modi per entrare */}
      <View style={{ gap: 10 }}>
        <Pressable
          onPress={() => router.push("/accedi")}
          accessibilityRole="button"
          style={({ pressed }) => [{ height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center" }, glassTint, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
        >
          <Txt style={{ color: "#fff", fontSize: 17, fontWeight: "600" }}>Accedi</Txt>
        </Pressable>
        <Pressable onPress={() => router.push("/register")} accessibilityRole="button" hitSlop={8} style={({ pressed }) => ({ alignSelf: "center", paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
          <Txt style={{ fontSize: 16, color: c.muted }}>
            Non hai un account? <Txt style={{ fontSize: 16, fontWeight: "700", color: c.brandInk }}>Registrati</Txt>
          </Txt>
        </Pressable>
      </View>
    </View>
  );
}
