import { Image } from "expo-image";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/theme/colors";
import { BackIcon } from "./icons";
import { RoundButton, Txt, Wordmark } from "./ui";

/**
 * Cornice di accesso e registrazione, come AuthFrame della webapp: icona, nome, frase e la scheda bianca col modulo.
 * Dalla 0.4.2 si aprono dalla landing (`/login`), quindi in alto c'è la freccia per tornarci.
 */
export function AuthForm({ subtitle, children, footer }: { subtitle: string; children: ReactNode; footer: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 16, paddingTop: insets.top + 40, paddingBottom: insets.bottom + 40 }}
    >
      <View style={{ alignItems: "center", marginBottom: 32 }}>
        <Image source={require("../../assets/images/icon.png")} style={{ width: 80, height: 80, borderRadius: 22.4, marginBottom: 16 }} accessibilityIgnoresInvertColors />
        <Wordmark size={40} />
        <Txt style={{ marginTop: 8, color: c.muted, textAlign: "center" }}>{subtitle}</Txt>
      </View>
      <View style={{ gap: 16, borderRadius: 24, backgroundColor: c.card, padding: 16 }}>{children}</View>
      <View style={{ marginTop: 24, flexDirection: "row", justifyContent: "center", flexWrap: "wrap" }}>{footer}</View>
    </ScrollView>
    <View style={{ position: "absolute", top: insets.top + 8, left: 16 }}>
      <RoundButton label="Indietro" onPress={() => (router.canGoBack() ? router.back() : router.replace("/login"))}>
        <BackIcon size={24} color={c.ink} />
      </RoundButton>
    </View>
    </View>
  );
}

/** «Non hai un account? Registrati»: testo grigio e link viola. */
export function AuthFooter({ text, link }: { text: string; link: ReactNode }) {
  const c = useColors();
  return (
    <Txt style={{ color: c.muted, textAlign: "center" }}>
      {text} {link}
    </Txt>
  );
}
