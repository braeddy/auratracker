import { registerSchema } from "@shared/schemas";
import { Link } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, type TextInputInstance, View } from "react-native";
import { AuthFooter, AuthForm } from "@/components/auth-form";
import { CheckIcon } from "@/components/icons";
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
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const nameRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  function toggleAccepted() {
    setAccepted(!accepted);
    if (!accepted) setErrors(({ terms: _t, ...rest }) => rest);
  }

  async function submit() {
    const parsed = registerSchema.safeParse({ username: username.trim(), displayName, password, email, acceptTerms: true });
    const found = parsed.success ? {} : zodFields(parsed.error);
    // dalla 0.21.0 età e termini si confermano con una casella da spuntare (prima bastava la frase): il server ne salva la data
    if (!accepted) found.terms = "Per creare l'account spunta la casella.";
    if (!parsed.success || !accepted) return setErrors(found);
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
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <Field
        ref={emailRef}
        label="Email (facoltativa)"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        hint="Serve solo per rientrare se dimentichi la password."
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <View>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
          <Pressable
            onPress={toggleAccepted}
            hitSlop={10}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: accepted }}
            accessibilityLabel="Ho almeno 14 anni e accetto i Termini d'uso e l'informativa privacy"
            style={{
              width: 26,
              height: 26,
              borderRadius: 8,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: accepted ? c.brand : "transparent",
              borderWidth: 2,
              borderColor: accepted ? c.brand : errors.terms ? c.bad : c.muted,
            }}
          >
            {accepted ? <CheckIcon size={16} color="#fff" strokeWidth={3} /> : null}
          </Pressable>
          <Txt style={{ flex: 1, fontSize: 14, lineHeight: 20, color: c.muted }} onPress={toggleAccepted}>
            Ho almeno 14 anni e accetto i{" "}
            <Txt onPress={openTerms} accessibilityRole="link" style={{ fontSize: 14, fontWeight: "600", color: c.brandInk }}>
              Termini d'uso
            </Txt>{" "}
            e l'
            <Txt onPress={openPrivacy} accessibilityRole="link" style={{ fontSize: 14, fontWeight: "600", color: c.brandInk }}>
              informativa privacy
            </Txt>
            .
          </Txt>
        </View>
        {errors.terms ? <Txt style={{ marginTop: 6, paddingLeft: 38, fontSize: 14, color: c.badInk }}>{errors.terms}</Txt> : null}
      </View>
      {failure ? <ErrorBox message={failure} /> : null}
      <Button title="Crea account" onPress={submit} loading={busy} />
    </AuthForm>
  );
}
