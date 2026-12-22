import { useAccountEmail, useRemoveEmail, useSetEmail } from "@common/account";
import { setEmailSchema } from "@shared/schemas";
import { useState } from "react";
import { View } from "react-native";
import { FormScreen } from "@/components/settings-ui";
import { Button, ErrorBox, Field, Spinner, Txt } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { zodFields } from "@/lib/form";
import { useColors } from "@/theme/colors";

/** Email per recuperare la password (dalla 0.31.0), come AccountEmailPage della webapp. */
export default function AccountEmailScreen() {
  const c = useColors();
  const status = useAccountEmail();
  const save = useSetEmail();
  const remove = useRemoveEmail();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const failed = save.error ?? remove.error;
  const server: Record<string, string | undefined> = failed instanceof ApiError ? failed.fields : {};
  const data = status.data;

  function done() {
    setEmail("");
    setPassword("");
  }
  function submit() {
    if (save.isPending || remove.isPending) return;
    remove.reset();
    const parsed = setEmailSchema.safeParse({ email, password });
    if (!parsed.success) return setErrors(zodFields(parsed.error));
    setErrors({});
    save.mutate(parsed.data, { onSuccess: done });
  }
  function onRemove() {
    save.reset();
    if (!password) return setErrors({ password: "Inserisci la password." });
    setErrors({});
    remove.mutate(password, { onSuccess: done });
  }

  return (
    <FormScreen title="Email">
      {status.isPending ? (
        <View style={{ alignItems: "center", paddingTop: 32 }}>
          <Spinner size={24} />
        </View>
      ) : !data ? (
        <ErrorBox message={status.error?.message ?? "Riprova."} />
      ) : (
        <View style={{ gap: 16, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
          <Txt style={{ color: c.muted }}>Serve solo per rientrare se dimentichi la password. Non la vede nessun altro utente.</Txt>
          {data.email ? (
            <Txt>
              ✅ <Txt style={{ fontWeight: "600" }}>{data.email}</Txt>
            </Txt>
          ) : null}
          {data.pending ? (
            <Txt accessibilityLiveRegion="polite">
              📬 Apri il link che abbiamo mandato a <Txt style={{ fontWeight: "600" }}>{data.pending}</Txt>. Vale 24 ore: guarda anche nello spam.
            </Txt>
          ) : null}
          {data.available ? (
            <Field
              label={data.email ? "Nuova email" : "Email"}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              error={errors.email ?? server.email}
            />
          ) : (
            <Txt style={{ fontWeight: "600" }}>Le email non sono ancora attive. Riprova più avanti.</Txt>
          )}
          {data.available || data.email ? (
            <Field
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={data.available ? submit : undefined}
              hint="Per confermare che sei tu."
              error={errors.password ?? server.password}
            />
          ) : null}
          {failed && !Object.keys(server).length ? <ErrorBox message={failed.message} /> : null}
          {data.available ? <Button title="Manda il link di conferma" onPress={submit} loading={save.isPending} disabled={remove.isPending} /> : null}
          {data.email ? <Button title="Togli l'email" variant="secondary" onPress={onRemove} loading={remove.isPending} disabled={save.isPending} /> : null}
        </View>
      )}
    </FormScreen>
  );
}
