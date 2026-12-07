import { Image } from "expo-image";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Alert, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppleLogo, GoogleLogo } from "@/components/icons";
import { Avatar, glassTint, Txt, Wordmark } from "@/components/ui";
import { useColors } from "@/theme/colors";

/** Due post finti, come quelli della landing della webapp: aggiunte entro ±1.000. */
const SAMPLES = [
  { id: "giulia", name: "Giulia", text: "Ha portato la torta per tutto l'ufficio senza che nessuno glielo chiedesse.", aura: 1000, label: "+1.000", tilt: "-3deg" },
  { id: "luca", name: "Luca", text: "Ha messo l'ananas sulla pizza. Davanti a un napoletano.", aura: -900, label: "−900", tilt: "2.5deg" },
] as const;

/**
 * La prima schermata di chi non ha fatto l'accesso: nome, frase, due post di esempio e i modi per entrare.
 * «Continua con Apple» (solo su iPhone) e «Continua con Google» ci sono già, ma per ora dicono che arrivano più avanti;
 * «Accedi con username» apre il modulo (`/accedi`), «Registrati» la registrazione.
 */
export default function WelcomeScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const rule = c.scheme === "dark" ? "rgba(255, 255, 255, 0.16)" : "rgba(29, 24, 45, 0.14)";

  const soon = (who: string) =>
    Alert.alert(`Accesso con ${who} in arrivo`, `Potrai entrare con il tuo account ${who} in uno dei prossimi aggiornamenti. Per ora accedi con username e password.`);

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
        {Platform.OS === "ios" ? (
          // Apple vuole il suo pulsante nero (bianco nel tema scuro), con il logo e «Continua con Apple»
          <AuthButton label="Continua con Apple" onPress={() => soon("Apple")} background={c.scheme === "dark" ? "#fff" : "#000"} color={c.scheme === "dark" ? "#000" : "#fff"} icon={<AppleLogo size={20} color={c.scheme === "dark" ? "#000" : "#fff"} />} />
        ) : null}
        <AuthButton label="Continua con Google" onPress={() => soon("Google")} background={c.card} color={c.ink} border={c.line} icon={<GoogleLogo size={19} />} />

        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 2 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={{ flex: 1, height: 1, backgroundColor: rule }} />
          <Txt style={{ fontSize: 13, color: c.muted }}>oppure</Txt>
          <View style={{ flex: 1, height: 1, backgroundColor: rule }} />
        </View>

        <Pressable
          onPress={() => router.push("/accedi")}
          accessibilityRole="button"
          style={({ pressed }) => [{ height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center" }, glassTint, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
        >
          <Txt style={{ color: "#fff", fontSize: 17, fontWeight: "600" }}>Accedi con username</Txt>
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

function AuthButton({ label, onPress, background, color, border, icon }: { label: string; onPress: () => void; background: string; color: string; border?: string; icon: ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        height: 54,
        borderRadius: 27,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        backgroundColor: background,
        borderWidth: border ? 1 : 0,
        borderColor: border,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      {icon}
      <Txt style={{ color, fontSize: 17, fontWeight: "600" }}>{label}</Txt>
    </Pressable>
  );
}
