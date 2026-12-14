import { displayNameSchema } from "@shared/schemas";
import { router } from "expo-router";
import { useState } from "react";
import { ActionSheetIOS, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RowList } from "@/components/friend-row";
import { CameraIcon } from "@/components/icons";
import { Row } from "@/components/settings-ui";
import { openPrivacy, openSupport, openTerms } from "@/lib/privacy";
import { showToast } from "@/components/toast";
import { Avatar, Button, ErrorBox, Field, Section, Spinner, TOP_BAR_HEIGHT, TopBar, Txt, glassTint } from "@/components/ui";
import { useIsAdmin, useRemoveAvatar, useUpdateName, useUploadAvatar } from "@/lib/account";
import { useAuth, useCurrentUser } from "@/lib/auth";
import { useCaptureListener } from "@/lib/capture";
import { pickFromSystem, SYSTEM_PICKER } from "@/lib/gallery";
import { APP_VERSION } from "@/lib/changelog";
import { openTutorial } from "@/lib/tutorial";
import { useColors } from "@/theme/colors";
import { UserName } from "@/components/badges";

/**
 * «Modifica profilo», come ProfileSettingsPage della webapp (/profilo/modifica): si apre dall'ingranaggio del profilo.
 * La foto si scatta con la nostra fotocamera o si sceglie dalla nostra galleria (solo foto), poi si ritaglia quadrata.
 */
export default function EditProfileScreen() {
  const me = useCurrentUser();
  const { logout } = useAuth();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const update = useUpdateName();
  const upload = useUploadAvatar();
  const remove = useRemoveAvatar();
  const isAdmin = useIsAdmin();
  const [name, setName] = useState(me.displayName);
  const [nameError, setNameError] = useState<string>();
  const [scrolled, setScrolled] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;

  // la foto arriva dalla fotocamera o dalla galleria (schermate sopra questa)
  useCaptureListener((m) => {
    if (m.type === "image") upload.mutate(m, { onSuccess: () => showToast({ message: "Foto aggiornata" }) });
  });

  function pickPhoto() {
    if (upload.isPending) return;
    const camera = () => router.push("/fotocamera?solo=foto");
    // su Android il selettore di sistema, senza permessi (dalla 0.13.5); su iPhone la nostra galleria
    const gallery = () =>
      SYSTEM_PICKER
        ? void pickFromSystem({ max: 1, onlyPhotos: true }).then(([m]) => m && upload.mutate(m, { onSuccess: () => showToast({ message: "Foto aggiornata" }) }))
        : router.push("/galleria?solo=foto");
    const drop = () => remove.mutate(undefined, { onSuccess: () => showToast({ message: "Foto rimossa" }) });
    const options = ["Scatta una foto", "Scegli dalla galleria", ...(me.avatarUrl ? ["Rimuovi foto"] : []), "Annulla"];
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { options, cancelButtonIndex: options.length - 1, destructiveButtonIndex: me.avatarUrl ? 2 : undefined, title: "Foto profilo" },
        (i) => [camera, gallery, me.avatarUrl ? drop : undefined][i]?.(),
      );
    } else {
      Alert.alert("Foto profilo", undefined, [
        { text: "Scatta una foto", onPress: camera },
        { text: "Scegli dalla galleria", onPress: gallery },
        ...(me.avatarUrl ? [{ text: "Rimuovi foto", style: "destructive" as const, onPress: drop }] : []),
        { text: "Annulla", style: "cancel" },
      ]);
    }
  }

  function saveName() {
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) return setNameError(parsed.error.issues[0]?.message);
    setNameError(undefined);
    update.mutate(parsed.data, { onSuccess: () => showToast({ message: "Nome salvato" }) });
  }

  function out() {
    setLeaving(true);
    void logout();
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
        keyboardShouldPersistTaps="handled"
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 2)}
        scrollEventThrottle={32}
      >
        {/* la tua scheda */}
        <View style={{ marginBottom: 24, flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
          <Pressable onPress={pickPhoto} accessibilityRole="button" accessibilityLabel="Cambia foto profilo" style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.95 : 1 }] })}>
            <Avatar user={me} size={72} />
            <View style={[glassTint, { position: "absolute", right: -4, bottom: -4, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" }]}>
              {upload.isPending || remove.isPending ? <Spinner size={16} color="#fff" /> : <CameraIcon size={16} color="#fff" />}
            </View>
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt style={{ fontSize: 20, lineHeight: 24, fontWeight: "700" }}>
              <UserName user={me} size={20} nudge={2} />
            </Txt>
            <Txt style={{ color: c.muted }}>@{me.username}</Txt>
            {me.avatarUrl ? (
              <Pressable onPress={() => remove.mutate(undefined, { onSuccess: () => showToast({ message: "Foto rimossa" }) })} disabled={remove.isPending} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start", opacity: remove.isPending ? 0.5 : 1 }}>
                <Txt style={{ fontSize: 15, fontWeight: "600", color: c.brandInk }}>Rimuovi foto</Txt>
              </Pressable>
            ) : null}
          </View>
        </View>
        {upload.error || remove.error ? (
          <View style={{ marginTop: -12, marginBottom: 24 }}>
            <ErrorBox message={(upload.error ?? remove.error)!.message} />
          </View>
        ) : null}

        <Section title="Il tuo nome">
          <View style={{ gap: 16, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
            <Field
              label="Nome visualizzato"
              value={name}
              onChangeText={(t) => {
                setName(t);
                if (nameError) setNameError(undefined);
              }}
              hint="È il nome che vedono gli amici."
              error={nameError}
              autoComplete="off"
              textContentType="none"
              returnKeyType="done"
              onSubmitEditing={saveName}
              maxLength={60}
            />
            {update.error ? <ErrorBox message={update.error.message} /> : null}
            <Button title="Salva" variant="secondary" loading={update.isPending} onPress={saveName} />
          </View>
        </Section>

        <Section title="App">
          <RowList>
            <Row icon="🎨" title="Aspetto e preferenze" detail="Tema, grandezza del testo, effetto vetro" onPress={() => router.push("/impostazioni?tab=generali")} />
            <Row icon="🔔" title="Notifiche" onPress={() => router.push("/impostazioni?tab=notifiche")} />
            <Row icon="🧭" title="Come funziona" detail="Rivedi il tutorial" onPress={openTutorial} />
            {isAdmin ? <Row icon="🛠️" title="Dashboard admin" detail="Statistiche, bacheca e utenti" onPress={() => router.push("/admin")} /> : null}
            <Row icon="ℹ️" title="Versione e novità" value={APP_VERSION} onPress={() => router.push("/impostazioni?tab=info")} />
            <Row icon="📜" title="Termini d'uso" detail="Le regole, segnalare e bloccare" onPress={openTerms} />
            <Row icon="🔒" title="Privacy" detail="Quali dati usiamo e perché" onPress={openPrivacy} />
            <Row icon="🛟" title="Supporto" detail="Aiuto e contatti" onPress={openSupport} />
          </RowList>
        </Section>

        <Section title="Account">
          <RowList>
            <Row icon="🪪" title="Username" value={`@${me.username}`} onPress={() => router.push("/username")} />
            <Row icon="🚫" title="Persone bloccate" onPress={() => router.push("/bloccati")} />
            <Row icon="🚪" title={leaving ? "Uscita…" : "Esci"} danger disabled={leaving} onPress={out} />
            <Row icon="🗑️" title="Elimina account" danger disabled={leaving} onPress={() => router.push("/elimina-account")} />
          </RowList>
        </Section>
      </ScrollView>
      <TopBar title="Modifica profilo" back bell={false} smallTitle scrolled={scrolled} />
    </KeyboardAvoidingView>
  );
}
