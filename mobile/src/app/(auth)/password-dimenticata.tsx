import { useForgotPassword } from "@common/account";
import { forgotPasswordSchema } from "@shared/schemas";
import { Link } from "expo-router";
import { useState } from "react";
import { AuthFooter, AuthForm } from "@/components/auth-form";
import { Button, ErrorBox, Field, Txt } from "@/components/ui";
import { zodFields } from "@/lib/form";
import { openSupport } from "@/lib/privacy";
import { font, useColors } from "@/theme/colors";

/** «Password dimenticata» (dalla 0.31.0), come ForgotPasswordPage della webapp. Il link dell'email si apre nel browser. */
export default function ForgotPasswordScreen() {
  const c = useColors();
  const forgot = useForgotPassword();
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState<string>();

  function submit() {
    const parsed = forgotPasswordSchema.safeParse({ identifier });
    if (!parsed.success) return setError(zodFields(parsed.error).identifier);
    setError(undefined);
    forgot.mutate(parsed.data.identifier);
  }

  return (
    <AuthForm
      title={forgot.isSuccess ? "Controlla la tua email" : "Password dimenticata?"}
      subtitle={forgot.isSuccess ? "Il link vale un'ora." : "Ti mandiamo un link per sceglierne una nuova."}
      footer={
        <AuthFooter
          text="Te la sei ricordata?"
          link={
            <Link href="/accedi" replace style={[font, { color: c.brandInk, fontSize: 16, fontWeight: "600" }]}>
              Accedi
            </Link>
          }
        />
      }
    >
      {forgot.isSuccess ? (
        <Txt accessibilityLiveRegion="polite" style={{ color: c.muted, textAlign: "center" }}>
          Se l'account esiste e ha un'email confermata, il link arriva tra poco. Guarda anche nello spam. Non avevi aggiunto un'email?{" "}
          <Txt onPress={openSupport} accessibilityRole="link" style={{ fontWeight: "600", color: c.brandInk }}>
            Scrivi al supporto
          </Txt>
          .
        </Txt>
      ) : (
        <>
          <Field
            label="Username o email"
            value={identifier}
            onChangeText={setIdentifier}
            error={error}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            keyboardType="email-address"
            returnKeyType="send"
            onSubmitEditing={submit}
          />
          {forgot.error ? <ErrorBox message={forgot.error.message} /> : null}
          <Button title="Mandami il link" onPress={submit} loading={forgot.isPending} />
        </>
      )}
    </AuthForm>
  );
}
