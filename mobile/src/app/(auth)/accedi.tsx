import { loginSchema } from "@shared/schemas";
import { Link } from "expo-router";
import { useRef, useState } from "react";
import { type TextInputInstance } from "react-native";
import { AuthFooter, AuthForm } from "@/components/auth-form";
import { Button, ErrorBox, Field } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { zodFields } from "@/lib/form";
import { font, useColors } from "@/theme/colors";

export default function UsernameLoginScreen() {
  const c = useColors();
  const [failure, setFailure] = useState<string | null>(null);
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  async function submit() {
    const parsed = loginSchema.safeParse({ username: username.trim(), password });
    if (!parsed.success) return setErrors(zodFields(parsed.error));
    setErrors({});
    setFailure(null);
    setBusy(true);
    try {
      await login(parsed.data);
    } catch (err) {
      setFailure(err instanceof ApiError ? err.message : "Si è verificato un errore. Riprova.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthForm
      title="Bentornato!"
      subtitle="Accedi con username e password."
      footer={
        <AuthFooter
          text="Non hai un account?"
          link={
            <Link href="/register" replace style={[font, { color: c.brandInk, fontSize: 16, fontWeight: "600" }]}>
              Registrati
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
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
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
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      {failure ? <ErrorBox message={failure} /> : null}
      <Button title="Accedi" onPress={submit} loading={busy} />
      <Link href="/password-dimenticata" style={[font, { color: c.brandInk, fontSize: 16, fontWeight: "600", textAlign: "center", paddingVertical: 8 }]}>
        Password dimenticata?
      </Link>
    </AuthForm>
  );
}
