import { NOTIFY_TYPES, type UserSettings } from "@shared/schemas";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AccessibilityInfo, Linking, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RowList } from "@/components/friend-row";
import { Segmented, Toggle } from "@/components/settings-ui";
import { Button, ErrorBox, Section, Spinner, TOP_BAR_HEIGHT, TopBar, Txt, Wordmark } from "@/components/ui";
import { useSaveSettings, useSettings } from "@/lib/account";
import { APP_CHANGELOG, APP_VERSION } from "@/lib/changelog";
import { post } from "@/lib/api";
import { disablePush, enablePush, pushAvailable, usePushState } from "@/lib/push";
import { setPrefs, usePrefs, type TextSize, type Theme } from "@/lib/prefs";
import { useColors } from "@/theme/colors";

const TABS = [
  { value: "generali", label: "Generali" },
  { value: "notifiche", label: "Notifiche" },
  { value: "info", label: "Info" },
] as const;
type TabId = (typeof TABS)[number]["value"];

/**
 * Le impostazioni, come SettingsPage della webapp (/impostazioni): tre sezioni scelte in alto (`?tab=`).
 * Le preferenze di «Generali» valgono solo su questo telefono; quelle delle notifiche su tutti i dispositivi.
 */
export default function SettingsScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<TabId>(TABS.some((t) => t.value === params.tab) ? (params.tab as TabId) : "generali");
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 2)}
        scrollEventThrottle={32}
      >
        <Segmented
          label="Sezioni delle impostazioni"
          options={TABS.map((t) => ({ value: t.value, label: t.label }))}
          value={tab}
          onChange={(id) => {
            setTab(id);
            router.setParams({ tab: id });
          }}
          style={{ marginBottom: 24 }}
        />
        {tab === "generali" ? <GeneralTab /> : tab === "notifiche" ? <NotificationsTab /> : <InfoTab />}
      </ScrollView>
      <TopBar title="Impostazioni" back bell={false} smallTitle scrolled={scrolled} />
    </View>
  );
}

/** «Riduci trasparenza» del telefono: allora il vetro resta spento, come `systemNoGlass` della webapp. */
function useSystemNoGlass() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceTransparencyEnabled().then(setOn);
    const sub = AccessibilityInfo.addEventListener("reduceTransparencyChanged", setOn);
    return () => sub.remove();
  }, []);
  return on;
}

function GeneralTab() {
  const c = useColors();
  const prefs = usePrefs();
  const noGlass = useSystemNoGlass();
  const a = (size: number) => <Txt style={{ fontSize: size, lineHeight: size + 6, fontWeight: "600", color: c.ink }}>A</Txt>;
  return (
    <>
      <Section title="Aspetto">
        <View style={{ gap: 20, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
          <View>
            <Txt style={{ marginBottom: 8, fontWeight: "600" }}>Tema</Txt>
            <Segmented<Theme>
              label="Tema"
              value={prefs.theme}
              onChange={(theme) => setPrefs({ theme })}
              options={[
                { value: "auto", label: "Automatico" },
                { value: "chiaro", label: "Chiaro" },
                { value: "scuro", label: "Scuro" },
              ]}
            />
          </View>
          <View>
            <Txt style={{ marginBottom: 8, fontWeight: "600" }}>Grandezza del testo</Txt>
            {/* le «A» non si ingrandiscono con la scelta: sono il campione di ogni grandezza */}
            <Segmented<TextSize>
              label="Grandezza del testo"
              value={prefs.textSize}
              onChange={(textSize) => setPrefs({ textSize })}
              options={[
                { value: 87.5, label: a(14), a11y: "Piccolo" },
                { value: 100, label: a(16), a11y: "Normale" },
                { value: 112.5, label: a(18), a11y: "Grande" },
                { value: 125, label: a(21), a11y: "Molto grande" },
              ]}
            />
          </View>
        </View>
        <View style={{ marginTop: 12 }}>
          <RowList>
            <Toggle
              label="Effetto vetro"
              hint={noGlass ? "Spento perché il telefono chiede meno trasparenza." : "Barre e pulsanti trasparenti. Se il telefono rallenta, spegnilo."}
              checked={prefs.glass && !noGlass}
              disabled={noGlass}
              onChange={(glass) => setPrefs({ glass })}
            />
          </RowList>
        </View>
      </Section>

      <Section title="Preferenze">
        <RowList>
          <Toggle label="Numeri per esteso" hint="2.500.000.000 invece di 2,5 Mld." checked={prefs.fullNumbers} onChange={(v) => setPrefs({ fullNumbers: v })} />
          <Toggle label="Riduci animazioni" hint="Niente movimenti: la barra in basso salta invece di scivolare." checked={prefs.reduceMotion} onChange={(v) => setPrefs({ reduceMotion: v })} />
        </RowList>
        <Txt style={{ marginTop: 8, paddingHorizontal: 4, fontSize: 14, color: c.muted }}>Queste scelte valgono solo su questo telefono.</Txt>
      </Section>
    </>
  );
}

const TYPE_LABELS: Record<(typeof NOTIFY_TYPES)[number], { label: string; hint: string }> = {
  post_about_you: { label: "Post su di te", hint: "Quando qualcuno pubblica un post che ti riguarda." },
  vote_needed: { label: "Post sui tuoi amici", hint: "Quando qualcuno scrive un post su un tuo amico e puoi dargli aura." },
  vote_closed: { label: "Risultati", hint: "" },
  friends: { label: "Amicizie", hint: "Quando qualcuno ti chiede l'amicizia o accetta la tua richiesta." },
  mentions: { label: "Menzioni", hint: "Quando qualcuno ti cita con @ in un commento." },
  comment_likes: { label: "Mi piace ai commenti", hint: "Quando a qualcuno piace un tuo commento." },
};

/** Le notifiche push di questo telefono (dalla 0.22.0): attiva, prova, disattiva, o il rimando alle Impostazioni di iOS. */
function PhonePush() {
  const c = useColors();
  const state = usePushState();
  const enable = useMutation({ mutationFn: enablePush });
  const disable = useMutation({ mutationFn: disablePush });
  const test = useMutation({ mutationFn: () => post<{ sent: number }>("/push/test", {}) });
  const error = enable.error ?? disable.error ?? test.error;
  // Ogni pulsante cancella l'esito degli altri: un errore della «Prova» non resta dopo «Disattiva».
  const run = (m: typeof enable | typeof disable | typeof test) => {
    for (const other of [enable, disable, test]) if (other !== m) other.reset();
    m.mutate();
  };
  return (
    <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16, gap: 12 }}>
      <Txt style={{ color: c.muted }}>
        {state === "denied"
          ? "Hai bloccato le notifiche per AuraTracker. Riattivale dalle Impostazioni del telefono, nella voce AuraTracker."
          : state === "on"
            ? "Attive su questo telefono."
            : "Ricevi un avviso anche ad app chiusa quando si parla della tua aura."}
      </Txt>
      {state === "denied" ? (
        <Button title="Apri le Impostazioni" variant="secondary" onPress={() => void Linking.openSettings()} />
      ) : state === "on" ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button title={test.isSuccess ? "Inviata ✓" : "Prova"} variant="secondary" loading={test.isPending} onPress={() => run(test)} style={{ flex: 1 }} />
          <Button title="Disattiva" variant="secondary" loading={disable.isPending} onPress={() => run(disable)} style={{ flex: 1 }} />
        </View>
      ) : (
        <Button title="Attiva le notifiche" loading={enable.isPending} onPress={() => run(enable)} />
      )}
      {error ? <ErrorBox message={error.message} /> : null}
    </View>
  );
}

function NotificationsTab() {
  const c = useColors();
  const settings = useSettings();
  const save = useSaveSettings();
  return (
    <>
      <Section title="Sul telefono">
        {pushAvailable ? (
          <PhonePush />
        ) : (
          <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
            <Txt style={{ color: c.muted }}>
              Questa versione dell'app non può ricevere notifiche ad app chiusa: arriveranno con quella dell'App Store. Intanto le trovi tutte nella
              campanella in alto.
            </Txt>
          </View>
        )}
      </Section>
      <Section title="Cosa ricevere">
        {settings.isPending ? (
          <Spinner />
        ) : settings.isError ? (
          <ErrorBox message={settings.error.message} onRetry={() => void settings.refetch()} />
        ) : (
          <RowList>
            {/* «vote_closed» serviva per le vecchie votazioni: non si mostra più */}
            {NOTIFY_TYPES.filter((t) => t !== "vote_closed").map((t) => (
              <Toggle
                key={t}
                label={TYPE_LABELS[t].label}
                hint={TYPE_LABELS[t].hint}
                checked={settings.data.push[t]}
                onChange={(v) => {
                  const next: UserSettings = { ...settings.data, push: { ...settings.data.push, [t]: v } };
                  save.mutate(next);
                }}
              />
            ))}
          </RowList>
        )}
        {save.error ? (
          <View style={{ marginTop: 8 }}>
            <ErrorBox message={save.error.message} />
          </View>
        ) : null}
        <Txt style={{ marginTop: 8, paddingHorizontal: 4, fontSize: 14, color: c.muted }}>Vale su tutti i tuoi dispositivi. Nella campanella trovi comunque tutto.</Txt>
      </Section>
    </>
  );
}

const fmtDate = (iso: string, month: "long" | "short") => new Date(`${iso}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month, year: "numeric" });

function InfoTab() {
  const c = useColors();
  return (
    <>
      <View style={{ marginBottom: 24, alignItems: "center", borderRadius: 16, backgroundColor: c.card, paddingHorizontal: 16, paddingVertical: 24 }}>
        <Image source={require("../../assets/images/icon.png")} style={{ width: 64, height: 64, borderRadius: 17 }} accessibilityIgnoresInvertColors />
        <View style={{ marginTop: 12 }}>
          <Wordmark size={24} />
        </View>
        <Txt style={{ marginTop: 4, fontSize: 14, color: c.muted, fontVariant: ["tabular-nums"] }}>
          Versione {APP_VERSION} · {fmtDate(APP_CHANGELOG[0]!.date, "long")}
        </Txt>
      </View>

      {APP_CHANGELOG.map((rel, i) => (
        <View key={rel.version} style={{ marginBottom: 24 }}>
          <View style={{ marginBottom: 8, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 }}>
            <Txt accessibilityRole="header" style={{ fontSize: 18, lineHeight: 22, fontWeight: "700" }}>
              Versione {rel.version}
            </Txt>
            {i === 0 ? (
              <View style={{ borderRadius: 999, backgroundColor: c.brand, paddingHorizontal: 8, paddingVertical: 2 }}>
                <Txt style={{ fontSize: 14, fontWeight: "600", color: "#fff" }}>attuale</Txt>
              </View>
            ) : null}
            <Txt style={{ marginLeft: "auto", fontSize: 14, color: c.muted }}>{fmtDate(rel.date, "short")}</Txt>
          </View>
          <View style={{ borderRadius: 16, backgroundColor: c.card, overflow: "hidden" }}>
            {rel.items.map((it, n) => (
              <View key={it} style={[{ paddingHorizontal: 16, paddingVertical: 12 }, n > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}>
                <Txt style={{ lineHeight: 22 }}>{it}</Txt>
              </View>
            ))}
          </View>
        </View>
      ))}
    </>
  );
}
