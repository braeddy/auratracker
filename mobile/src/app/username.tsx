import { usernameSchema } from "@shared/schemas";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CheckIcon } from "@/components/icons";
import { showToast } from "@/components/toast";
import { Button, ErrorBox, Field, Spinner, TOP_BAR_HEIGHT, TopBar, Txt } from "@/components/ui";
import { useUsernameAvailable } from "@common/account";
import { useChangeUsername } from "@/lib/account";
import { ApiError } from "@/lib/api";
import { useCurrentUser } from "@/lib/auth";
import { useColors } from "@/theme/colors";

/** Quanto aspettare dopo l'ultima lettera prima di chiedere al server se lo username è libero. */
const CHECK_DELAY_MS = 400;

/**
 * Cambio username, come ChangeUsernamePage della webapp (/profilo/username). Due passi: il nuovo username (il server
 * dice mentre si scrive se è libero), poi la conferma con la password dell'account.
 */
export default function ChangeUsernameScreen() {
  const me = useCurrentUser();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const change = useChangeUsername();
  const [value, setValue] = useState("");
  const [checked, setChecked] = useState("");
  const [step, setStep] = useState<"username" | "password">("username");
  const [password, setPassword] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;

  const trimmed = value.trim().replace(/^@/, "");
  useEffect(() => {
    const t = setTimeout(() => setChecked(trimmed), CHECK_DELAY_MS);
    return () => clearTimeout(t);
  }, [trimmed]);

  // prima il formato, qui sul telefono (stessi controlli del server), poi la disponibilità
  const format = trimmed ? usernameSchema.safeParse(trimmed) : null;
  const formatError = format && !format.success ? format.error.issues[0]?.message : undefined;
  const availability = useUsernameAvailable(format?.success ? checked : "");
  const settled = checked === trimmed && !availability.isFetching;
  const available = !!format?.success && settled && availability.data?.available === true;
  const serverError = settled && availability.data && !availability.data.available ? availability.data.error : undefined;
  const fields: Record<string, string | undefined> = change.error instanceof ApiError ? change.error.fields : {};

  function next() {
    if (!available) return;
    change.reset();
    setStep("password");
  }

  function confirm() {
    if (!password) return;
    change.mutate(
      { username: trimmed, password },
      {
        onSuccess: ({ user }) => {
          showToast({ message: `Ora sei @${user.username}` });
          router.back();
        },
        onError: (err) => {
          // username preso nel frattempo da qualcun altro: si torna a sceglierne un altro
          if (err instanceof ApiError && err.fields.username) setStep("username");
          setPassword("");
        },
      },
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 2)} scrollEventThrottle={32} contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        {step === "username" ? (
          <View style={{ gap: 16, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
            <Txt style={{ color: c.muted }}>
              Adesso sei <Txt style={{ fontWeight: "600", color: c.ink }}>@{me.username}</Txt>. Con quello nuovo ti cercano gli amici e accedi all'app; amici,
              post e aura restano tutti.
            </Txt>
            <Field
              label="Nuovo username"
              value={value}
              onChangeText={(t) => {
                setValue(t);
                if (change.error) change.reset();
              }}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              autoComplete="off"
              textContentType="none"
              returnKeyType="next"
              onSubmitEditing={next}
              maxLength={30}
              placeholder="es. marco.rossi"
              autoFocus
              error={formatError ?? serverError ?? fields.username}
            />
            {/* lo stato del controllo, sotto il campo (l'errore lo mostra già il campo) */}
            {format?.success && !serverError && !fields.username ? (
              <View accessibilityLiveRegion="polite" style={{ marginTop: -8, flexDirection: "row", alignItems: "center", gap: 6 }}>
                {available ? <CheckIcon size={16} color={c.upInk} strokeWidth={3} /> : <Spinner size={16} />}
                <Txt style={{ fontSize: 14, fontWeight: "600", color: available ? c.upInk : c.muted }}>{available ? `@${trimmed} è libero` : "Controllo se è libero…"}</Txt>
              </View>
            ) : null}
            {availability.isError ? <ErrorBox message={availability.error.message} /> : null}
            <Button title="Continua" onPress={next} disabled={!available} />
          </View>
        ) : (
          <View style={{ gap: 16, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
            <Txt>
              Il tuo username diventerà <Txt style={{ fontWeight: "700" }}>@{trimmed}</Txt>. Per confermare, inserisci la password del tuo account.
            </Txt>
            <Field
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={confirm}
              autoFocus
              error={fields.password}
            />
            {change.error && !fields.password && !fields.username ? <ErrorBox message={change.error.message} /> : null}
            <Button title="Cambia username" onPress={confirm} loading={change.isPending} disabled={!password} />
            <Button title="Indietro" variant="secondary" onPress={() => setStep("username")} disabled={change.isPending} />
          </View>
        )}
      </ScrollView>
      <TopBar title="Cambia username" back bell={false} smallTitle scrolled={scrolled} />
    </KeyboardAvoidingView>
  );
}
