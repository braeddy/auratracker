import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, ErrorBox, Field, TOP_BAR_HEIGHT, TopBar, Txt } from "@/components/ui";
import { useDeleteAccount } from "@/lib/account";
import { ApiError } from "@/lib/api";
import { useCurrentUser } from "@/lib/auth";
import { openPrivacy } from "@/lib/privacy";
import { useColors } from "@/theme/colors";

/** Cosa sparisce: lo stesso elenco della webapp (DELETED_ITEMS in src/client/pages/DeleteAccountPage.tsx). */
const DELETED_ITEMS = [
  "il profilo: nome, username, foto ed email",
  "i post che hai scritto e quelli su di te, con foto, video, commenti e reazioni",
  "l'aura che hai dato agli altri (la loro aura si ricalcola)",
  "amicizie, richieste, notifiche e i tuoi commenti e reazioni sui post degli altri",
];

/**
 * Elimina account (dalla 0.10.0), come DeleteAccountPage della webapp (/profilo/elimina): l'elenco di cosa sparisce,
 * la password per conferma, «Elimina per sempre». Apple chiede che l'account si possa eliminare dall'app.
 */
export default function DeleteAccountScreen() {
  const me = useCurrentUser();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const del = useDeleteAccount();
  const [password, setPassword] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const fields: Record<string, string | undefined> = del.error instanceof ApiError ? del.error.fields : {};

  function confirm() {
    if (!password || del.isPending) return;
    // dopo l'eliminazione l'app esce da sola e mostra la landing
    del.mutate(password, { onError: () => setPassword("") });
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 2)}
        scrollEventThrottle={32}
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR_HEIGHT + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: 16, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
          <Txt>
            Stai per eliminare l'account <Txt style={{ fontWeight: "700" }}>@{me.username}</Txt>. Spariscono subito e per sempre:
          </Txt>
          <View style={{ gap: 4 }}>
            {DELETED_ITEMS.map((item) => (
              <View key={item} style={{ flexDirection: "row", gap: 8, paddingLeft: 4 }}>
                <Txt style={{ color: c.muted }}>•</Txt>
                <Txt style={{ flex: 1, color: c.muted }}>{item}</Txt>
              </View>
            ))}
          </View>
          <Txt style={{ fontWeight: "600", color: c.badInk }}>Non si può annullare.</Txt>
          <Field
            label="Password"
            value={password}
            onChangeText={(t) => {
              setPassword(t);
              if (del.error) del.reset();
            }}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            autoCapitalize="none"
            returnKeyType="done"
            onSubmitEditing={confirm}
            hint="Per conferma, inserisci la password del tuo account."
            error={fields.password}
          />
          {del.error && !fields.password ? <ErrorBox message={del.error.message} /> : null}
          <Button title="Elimina per sempre" variant="danger" onPress={confirm} loading={del.isPending} disabled={!password} />
          <Button title="Annulla" variant="secondary" onPress={() => router.back()} disabled={del.isPending} />
        </View>
        <Pressable onPress={openPrivacy} accessibilityRole="link" style={{ marginTop: 16, alignSelf: "center", minHeight: 44, justifyContent: "center" }}>
          <Txt style={{ fontSize: 14, color: c.muted }}>
            Come trattiamo i tuoi dati: <Txt style={{ fontSize: 14, fontWeight: "600", color: c.brandInk }}>informativa privacy</Txt>
          </Txt>
        </Pressable>
      </ScrollView>
      <TopBar title="Elimina account" back bell={false} smallTitle scrolled={scrolled} />
    </KeyboardAvoidingView>
  );
}
