import { useChangePassword } from "@common/account";
import { changePasswordSchema } from "@shared/schemas";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { type TextInputInstance, View } from "react-native";
import { FormScreen } from "@/components/settings-ui";
import { showToast } from "@/components/toast";
import { Button, ErrorBox, Field } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { zodFields } from "@/lib/form";
import { useColors } from "@/theme/colors";

/** Cambia password (dalla 0.31.0), come ChangePasswordPage della webapp: gli altri dispositivi escono, questo resta dentro. */
export default function ChangePasswordScreen() {
  const c = useColors();
  const change = useChangePassword();
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const newRef = useRef<TextInputInstance>(null);
  const server: Record<string, string | undefined> = change.error instanceof ApiError ? change.error.fields : {};

  function submit() {
    if (change.isPending) return;
    const parsed = changePasswordSchema.safeParse({ currentPassword, newPassword });
    if (!parsed.success) return setErrors(zodFields(parsed.error));
    setErrors({});
    change.mutate(parsed.data, {
      onSuccess: () => {
        showToast({ message: "Password cambiata" });
        router.back();
      },
    });
  }

  return (
    <FormScreen title="Cambia password">
      <View style={{ gap: 16, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
        <Field
          label="Password di adesso"
          value={currentPassword}
          onChangeText={setCurrent}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => newRef.current?.focus()}
          error={errors.currentPassword ?? server.currentPassword}
        />
        <Field
          ref={newRef}
          label="Nuova password"
          value={newPassword}
          onChangeText={setNew}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
          onSubmitEditing={submit}
          hint="Almeno 8 caratteri. Gli altri dispositivi usciranno dall'account."
          error={errors.newPassword ?? server.newPassword}
        />
        {change.error && !Object.keys(server).length ? <ErrorBox message={change.error.message} /> : null}
        <Button title="Cambia password" onPress={submit} loading={change.isPending} />
      </View>
    </FormScreen>
  );
}
