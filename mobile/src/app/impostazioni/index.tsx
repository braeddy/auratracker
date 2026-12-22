import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { UserName } from "@/components/badges";
import { RowList } from "@/components/friend-row";
import { ChevronRightIcon } from "@/components/icons";
import { Row } from "@/components/settings-ui";
import { Avatar, Section, TOP_BAR_HEIGHT, TopBar, Txt } from "@/components/ui";
import { useIsAdmin } from "@common/admin";
import { useAuth, useCurrentUser } from "@/lib/auth";
import { APP_VERSION } from "@/lib/changelog";
import { openPrivacy, openSupport, openTerms } from "@/lib/privacy";
import { openTutorial } from "@common/tutorial";
import { useColors } from "@/theme/colors";

/** I vecchi indirizzi con ?tab= (fino all'app 0.26.0) portano alla sottopagina giusta. */
const OLD_TABS: Record<string, string> = { generali: "aspetto", notifiche: "notifiche", info: "info" };

/**
 * Le impostazioni (dall'app 0.26.0), come SettingsPage della webapp: un solo elenco a gruppi, dall'ingranaggio del profilo.
 * Foto, nome, descrizione e username stanno in «Modifica profilo» (la scheda in cima).
 */
export default function SettingsScreen() {
  const me = useCurrentUser();
  const { logout } = useAuth();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const isAdmin = useIsAdmin();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [scrolled, setScrolled] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;

  const oldTab = OLD_TABS[params.tab ?? ""];
  if (oldTab) return <Redirect href={`/impostazioni/${oldTab}`} />;

  function out() {
    setLeaving(true);
    void logout();
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 2)}
        scrollEventThrottle={32}
      >
        {/* la tua scheda in cima: porta a «Modifica profilo» */}
        <Pressable
          onPress={() => router.push("/modifica")}
          accessibilityRole="button"
          accessibilityLabel="Modifica profilo"
          style={({ pressed }) => ({ marginBottom: 24, flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 16, backgroundColor: pressed ? c.fill : c.card, padding: 16 })}
        >
          <Avatar user={me} size={56} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt style={{ fontSize: 18, lineHeight: 22, fontWeight: "700" }}>
              <UserName user={me} size={18} nudge={2} />
            </Txt>
            <Txt style={{ color: c.muted }}>Modifica profilo</Txt>
          </View>
          <ChevronRightIcon size={20} color={c.muted} />
        </Pressable>

        <Section title="Preferenze">
          <RowList>
            <Row icon="🎨" title="Aspetto" detail="Tema, testo, effetto vetro, numeri" onPress={() => router.push("/impostazioni/aspetto")} />
            <Row icon="🔔" title="Notifiche" onPress={() => router.push("/impostazioni/notifiche")} />
          </RowList>
        </Section>

        <Section title="Privacy e sicurezza">
          <RowList>
            <Row icon="✉️" title="Email" detail="Per rientrare se dimentichi la password" onPress={() => router.push("/impostazioni/email")} />
            <Row icon="🔑" title="Cambia password" onPress={() => router.push("/impostazioni/password")} />
            <Row icon="🗂️" title="Post archiviati" detail="Li vedi solo tu" onPress={() => router.push("/archiviati")} />
            <Row icon="🚫" title="Persone bloccate" onPress={() => router.push("/bloccati")} />
          </RowList>
        </Section>

        <Section title="Aiuto">
          <RowList>
            <Row icon="🧭" title="Come funziona" detail="Rivedi il tutorial" onPress={openTutorial} />
            <Row icon="🛟" title="Supporto" detail="Aiuto e contatti" onPress={openSupport} />
            <Row icon="📜" title="Termini d'uso" detail="Le regole, segnalare e bloccare" onPress={openTerms} />
            <Row icon="🔒" title="Privacy" detail="Quali dati usiamo e perché" onPress={openPrivacy} />
          </RowList>
        </Section>

        <Section title="Info">
          <RowList>
            <Row icon="ℹ️" title="Versione e novità" value={APP_VERSION} onPress={() => router.push("/impostazioni/info")} />
            {isAdmin ? <Row icon="🛠️" title="Dashboard admin" detail="Statistiche, bacheca e utenti" onPress={() => router.push("/admin")} /> : null}
          </RowList>
        </Section>

        <Section>
          <RowList>
            <Row icon="🚪" title={leaving ? "Uscita…" : "Esci"} danger disabled={leaving} onPress={out} />
            <Row icon="🗑️" title="Elimina account" danger disabled={leaving} onPress={() => router.push("/elimina-account")} />
          </RowList>
        </Section>
      </ScrollView>
      <TopBar title="Impostazioni" back bell={false} smallTitle scrolled={scrolled} />
    </View>
  );
}
