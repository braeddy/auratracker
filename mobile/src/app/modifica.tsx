import { bioSchema, displayNameSchema, LIMITS } from "@shared/schemas";
import { router } from "expo-router";
import { useState } from "react";
import { ActionSheetIOS, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RowList } from "@/components/friend-row";
import { CameraIcon } from "@/components/icons";
import { Row } from "@/components/settings-ui";
import { showToast } from "@/components/toast";
import { Avatar, Button, ErrorBox, Field, Section, Spinner, TOP_BAR_HEIGHT, TopBar, Txt, glassTint } from "@/components/ui";
import { useRemoveAvatar, useUpdateProfile, useUploadAvatar } from "@/lib/account";
import { useCurrentUser } from "@/lib/auth";
import { useCaptureListener } from "@/lib/capture";
import { pickFromSystem, SYSTEM_PICKER } from "@/lib/gallery";
import { useColors } from "@/theme/colors";
import { useUserProfile } from "@common/stats";
import { UserName } from "@/components/badges";

/**
 * «Modifica profilo», come ProfileSettingsPage della webapp (/profilo/modifica): dal pulsante nel riquadro del profilo
 * o dalla scheda in cima alle Impostazioni. Dall'app 0.27.0 contiene solo foto, nome, descrizione e username.
 * La foto si scatta con la nostra fotocamera o si sceglie dalla nostra galleria (solo foto), poi si ritaglia quadrata.
 */
export default function EditProfileScreen() {
  const me = useCurrentUser();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const update = useUpdateProfile();
  const upload = useUploadAvatar();
  const remove = useRemoveAvatar();
  const [name, setName] = useState(me.displayName);
  const [nameError, setNameError] = useState<string>();
  // la descrizione sta nel profilo: finché non arriva il campo resta in attesa
  const profile = useUserProfile(me.id);
  const [bio, setBio] = useState<string>();
  const bioValue = bio ?? profile.data?.bio ?? "";
  const [bioError, setBioError] = useState<string>();
  const [scrolled, setScrolled] = useState(false);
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

  function saveProfile() {
    const parsed = displayNameSchema.safeParse(name);
    const parsedBio = bioSchema.safeParse(bioValue);
    setNameError(parsed.success ? undefined : parsed.error.issues[0]?.message);
    setBioError(parsedBio.success ? undefined : parsedBio.error.issues[0]?.message);
    if (!parsed.success || !parsedBio.success) return;
    update.mutate(
      { displayName: parsed.data, bio: parsedBio.data },
      {
        onSuccess: () => {
          setBio(parsedBio.data);
          showToast({ message: "Profilo salvato" });
        },
      },
    );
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

        <Section title="Il tuo profilo">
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
              maxLength={60}
            />
            <Field
              label={`Descrizione · ${bioValue.trim().length}/${LIMITS.bioMax}`}
              value={bioValue}
              editable={!profile.isPending}
              onChangeText={(t) => {
                setBio(t);
                if (bioError) setBioError(undefined);
              }}
              placeholder="Qualcosa su di te: la vedono tutti nel tuo profilo."
              error={bioError}
              multiline
              autoComplete="off"
              textContentType="none"
              maxLength={LIMITS.bioMax + 20}
            />
            {update.error ? <ErrorBox message={update.error.message} /> : null}
            <Button title="Salva" variant="secondary" loading={update.isPending} onPress={saveProfile} />
          </View>
        </Section>

        <Section title="Account">
          <RowList>
            <Row icon="🪪" title="Username" value={`@${me.username}`} onPress={() => router.push("/username")} />
          </RowList>
          <Txt style={{ marginTop: 8, paddingHorizontal: 4, fontSize: 14, color: c.muted }}>Preferenze, notifiche, aiuto e uscita stanno nelle Impostazioni (l'ingranaggio nel profilo).</Txt>
        </Section>
      </ScrollView>
      <TopBar title="Modifica profilo" back bell={false} smallTitle scrolled={scrolled} />
    </KeyboardAvoidingView>
  );
}
