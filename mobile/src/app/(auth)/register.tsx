import { registerSchema } from "@shared/schemas";
import { Link } from "expo-router";
import { useRef, useState } from "react";
import { type TextInputInstance } from "react-native";
import { AuthFooter, AuthForm } from "@/components/auth-form";
import { Button, ErrorBox, Field, Txt } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { zodFields } from "@/lib/form";
import { openPrivacy, openTerms } from "@/lib/privacy";
import { font, useColors } from "@/theme/colors";

export default function RegisterScreen() {
  const c = useColors();
  const [failure, setFailure] = useState<string | null>(null);
  const { register } = useAuth();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  async function submit() {
    // il testo sotto «Crea account» dice che si accettano i termini (dalla 0.11.0): il server ne salva la data
    const parsed = registerSchema.safeParse({ username: username.trim(), displayName, password, acceptTerms: true });
    if (!parsed.success) return setErrors(zodFields(parsed.error));
    setErrors({});
    setFailure(null);
    setBusy(true);
    try {
      await register(parsed.data);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length > 0) setErrors(err.fields);
      else setFailure(err instanceof ApiError ? err.message : "Si è verificato un errore. Riprova.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthForm
      title="Crea il tuo account"
      subtitle="Inizia a farmare aura con i tuoi amici."
      footer={
        <AuthFooter
          text="Hai già un account?"
          link={
            <Link href="/accedi" replace style={[font, { color: c.brandInk, fontSize: 16, fontWeight: "600" }]}>
              Accedi
            </Link>
          }
        />
      }
    >
      <Field
        label="Username"
        value={username}
        onChangeText={setUsername}
        error={errors.username}
        hint="Lettere, numeri, punto e underscore."
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username-new"
        textContentType="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => nameRef.current?.focus()}
      />
      <Field
        ref={nameRef}
        label="Nome visualizzato"
        value={displayName}
        onChangeText={setDisplayName}
        error={errors.displayName}
        autoComplete="nickname"
        textContentType="nickname"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <Field
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        hint="Almeno 8 caratteri."
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      {failure ? <ErrorBox message={failure} /> : null}
      <Button title="Crea account" onPress={submit} loading={busy} />
      <Txt style={{ textAlign: "center", fontSize: 14, color: c.muted }}>
        Creando l'account accetti i{" "}
        <Txt onPress={openTerms} accessibilityRole="link" style={{ fontSize: 14, fontWeight: "600", color: c.brandInk }}>
          Termini d'uso
        </Txt>{" "}
        e l'
        <Txt onPress={openPrivacy} accessibilityRole="link" style={{ fontSize: 14, fontWeight: "600", color: c.brandInk }}>
          informativa privacy
        </Txt>
        .
      </Txt>
    </AuthForm>
  );
}
