import { joinNames } from "@shared/people";
import { offenseError } from "@shared/moderation";
import { LIMITS } from "@shared/schemas";
import type { UserPublic } from "@shared/types";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AuraPicker, type VoteParse } from "@/components/aura-picker";
import { CheckIcon, SearchIcon } from "@/components/icons";
import { MediaStrip } from "@/components/media-strip";
import { showToast } from "@/components/toast";
import { Avatar, EmptyState, ErrorBox, glassTint, Spinner, TOP_BAR_HEIGHT, TopBar, Txt } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useCaptureListener, type PickedMedia } from "@/lib/capture";
import { useFriends } from "@common/friends";
import { useCreatePost } from "@common/posts";
import { checkLocalFile, useUploadPostMedia, type UploadedMedia } from "@/lib/compose";
import { clearDraft, loadDraft, saveDraft } from "@common/draft";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { font, useColors, useWall, type Palette } from "@/theme/colors";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Schede bianche come nel tutorial della webapp: angoli morbidi e un'ombra leggera. */
const card = (c: Palette): ViewStyle => ({ borderRadius: 24, backgroundColor: c.card, boxShadow: "0 8px 24px -14px rgba(0, 0, 0, 0.3)" });

/**
 * Nuovo post (NewPostPage della webapp): in alto «Su chi?» con le foto grandi degli amici (anche più di una) e sotto
 * l'aura; poi una scheda unica con la foto o il video (scelti nella fila di riquadri, senza anteprima grande) e il racconto; «Pubblica» attaccato al fondo dello schermo.
 * Si apre sopra le schede, senza la barra in basso (come nella webapp, dove la capsula sparisce in /nuovo).
 */
export default function NewPostScreen() {
  const c = useColors();
  const wall = useWall();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const friends = useFriends();
  // tirando giù si ricaricano gli amici (qualcuno ha appena accettato la richiesta)
  const { refreshControl, scrollProps } = usePullRefresh(() => friends.refetch(), insets.top + TOP_BAR_HEIGHT);
  const create = useCreatePost();
  const { persona } = useLocalSearchParams<{ persona?: string }>();
  // Le persone del post, nell'ordine in cui le hai toccate (la prima è quella principale).
  // la bozza lasciata l'ultima volta su questo telefono (dalla 0.13.0); con ?persona= vale quella persona
  const [draft] = useState(() => loadDraft<UploadedMedia>(me.id, checkLocalFile));
  const [targets, setTargets] = useState<string[]>(() => (persona ? [persona] : (draft?.targets ?? [])));
  const [q, setQ] = useState("");
  const [body, setBody] = useState(draft?.body ?? "");
  const [vote, setVote] = useState<VoteParse>(() => (draft?.vote ? { ok: true, value: draft.vote } : { ok: false, error: null }));
  // cambia per far ripartire AuraPicker da zero quando si scarta la bozza
  const [pickerKey, setPickerKey] = useState(0);
  const [touched, setTouched] = useState(false);
  const [progress, setProgress] = useState(0);
  const upload = useUploadPostMedia(setProgress);
  // fino a 10 foto e video (dalla 0.13.0): quelli caricati, nell'ordine del post, e quelli in coda (uno alla volta)
  const [media, setMedia] = useState<UploadedMedia[]>(draft?.media ?? []);
  const [queue, setQueue] = useState<PickedMedia[]>([]);
  const published = useRef(false);
  const sending = useRef(false);
  const [scrolled, setScrolled] = useState(false);
  const [storyFocused, setStoryFocused] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const storyRef = useRef(false);

  // con la tastiera aperta «Pubblica» le sta sopra; scrivendo il racconto la pagina scorre fino al campo
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => {
      setKeyboard(true);
      // aspetta che KeyboardAvoidingView abbia ristretto la pagina, poi scorre
      if (storyRef.current) setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 120);
    });
    const hide = Keyboard.addListener("keyboardWillHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // la bozza ripresa: lo dice il toast, con «Scarta»
  useEffect(() => {
    if (!draft) return;
    showToast({
      message: "Bozza ripresa",
      duration: 6000,
      action: {
        label: "Scarta",
        onPress: () => {
          clearDraft(me.id);
          setTargets(persona ? [persona] : []);
          setBody("");
          setVote({ ok: false, error: null });
          setPickerKey((k) => k + 1);
          setMedia([]);
          setQueue([]);
        },
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // la bozza si salva mentre scrivi (400 ms dopo l'ultima modifica); solo le foto già caricate
  const voteValue = vote.ok ? vote.value : null;
  useEffect(() => {
    if (published.current) return;
    const t = setTimeout(() => saveDraft(me.id, { targets, body, vote: voteValue, media }), 400);
    return () => clearTimeout(t);
  }, [me.id, targets, body, voteValue, media]);

  // una alla volta: quando il caricamento finisce parte il prossimo in coda
  useEffect(() => {
    // il ref, perché isPending arriva un attimo dopo mutate: senza, ne partirebbero due insieme
    if (sending.current || upload.isPending || queue.length === 0) return;
    const next = queue[0]!;
    sending.current = true;
    setQueue((cur) => cur.slice(1));
    upload.mutate(next, {
      onSuccess: (m) => setMedia((cur) => (cur.length >= LIMITS.postMediaMax ? cur : [...cur, m])),
      onSettled: () => {
        sending.current = false;
        // il prossimo della coda
        setQueue((cur) => [...cur]);
      },
    });
  }, [queue, upload]);

  // In cima «Io», poi gli amici in ordine alfabetico; la ricerca filtra per nome o username.
  const people = useMemo<UserPublic[]>(() => {
    const list = [...(friends.data?.friends ?? [])].sort((a, b) => a.displayName.localeCompare(b.displayName, "it"));
    return [me, ...list];
  }, [friends.data, me]);
  const term = norm(q.trim().replace(/^@/, ""));
  const shown = term ? people.filter((u) => norm(u.displayName).includes(term) || norm(u.username).includes(term)) : people;
  const noFriends = friends.isSuccess && friends.data.friends.length === 0;

  const selfIn = targets.includes(me.id);
  // Foto o video di altre persone (dalla 0.19.0): il post aspetta il loro sì, e se dicono no esce solo il testo.
  const needsConsent = media.length > 0 && targets.some((id) => id !== me.id);
  // Filtro dei testi offensivi (dalla 0.20.0): si vede subito, mentre si scrive.
  const offense = offenseError(body);
  const errors = {
    target: targets.length === 0 ? "Scegli almeno una persona." : undefined,
    body: offense
      ? offense
      : !body.trim()
      ? media.length === 0
        ? "Racconta cosa è successo o aggiungi una foto o un video."
        : needsConsent
          ? "Scrivi cosa è successo: se le foto non vengono approvate, il post esce solo con il testo."
          : undefined
      : undefined,
    vote: !selfIn && !vote.ok ? (vote.error ?? "Scegli quanta aura dare.") : undefined,
  };
  const valid = !errors.target && !errors.body && !errors.vote;
  const selected = targets.map((id) => people.find((u) => u.id === id)).filter((u): u is UserPublic => !!u);
  const names = joinNames(selected.filter((u) => u.id !== me.id).map((u) => u.displayName.split(" ")[0]!));
  const multi = targets.length > 1;
  const full = targets.length >= LIMITS.postPeopleMax;
  const toggle = (id: string) =>
    setTargets((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= LIMITS.postPeopleMax ? cur : [...cur, id]));

  function submit() {
    setTouched(true);
    if (!valid || create.isPending || uploading) return;
    const keys = media.map((m) => m.key);
    create.mutate(
      {
        targetUserIds: targets,
        body: body.trim(),
        proposedValue: !selfIn && vote.ok ? vote.value : undefined,
        // imageKey anche per un worker vecchio; imageKeys li porta tutti (dalla webapp 2.18.0)
        imageKey: keys[0],
        imageKeys: keys.length > 1 ? keys : undefined,
      },
      {
        onSuccess: (p) => {
          published.current = true;
          clearDraft(me.id);
          if (p.awaiting)
            showToast({
              message: `Post pronto: esce quando ${p.awaiting.pending.length > 1 ? "le persone approvano" : `${p.awaiting.pending[0]?.displayName.split(" ")[0] ?? "la persona"} approva`} foto e video. Se dicono no, esce solo il testo.`,
            });
          router.replace(`/p/${p.id}`);
        },
      },
    );
  }

  const uploading = upload.isPending || queue.length > 0;
  const attachedCount = media.length + queue.length + (upload.isPending ? 1 : 0);

  function onAsset(asset: PickedMedia) {
    if (attachedCount >= LIMITS.postMediaMax) {
      showToast({ message: `Al massimo ${LIMITS.postMediaMax} foto o video.` });
      return;
    }
    // la stessa foto due volte no
    if (asset.assetId && [...media, ...queue].some((m) => m.assetId === asset.assetId)) return;
    setQueue((cur) => [...cur, asset]);
  }

  function onRemove(id: string) {
    setMedia((cur) => cur.filter((m) => m.key !== id));
    setQueue((cur) => cur.filter((m) => m.uri !== id));
  }
  // la foto o il video dalla nostra fotocamera (un'altra schermata, sopra questa)
  useCaptureListener(onAsset);

  const bottom = keyboard ? 8 : Math.max(12, insets.bottom - 8);

  return (
    <View style={[{ flex: 1 }, wall]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + TOP_BAR_HEIGHT, paddingHorizontal: 16, paddingBottom: 8 }}
          scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          {...scrollProps((e) => setScrolled(e.nativeEvent.contentOffset.y > 2))}
          scrollEventThrottle={32}
        >
          {/* 1. Chi e quanta aura */}
          <View style={[card(c), { marginBottom: 16, padding: 16 }]}>
            <Txt style={{ marginBottom: 8, paddingHorizontal: 4, fontSize: 14, fontWeight: "600", color: c.muted }}>
              Su chi? <Txt style={{ fontSize: 14, color: c.muted }}>{full ? `Al massimo ${LIMITS.postPeopleMax} persone.` : "Puoi sceglierne più di una."}</Txt>
            </Txt>
            {friends.isPending ? (
              <Spinner />
            ) : friends.isError ? (
              <ErrorBox message={friends.error.message} onRetry={() => void friends.refetch()} />
            ) : (
              <>
                {people.length > 6 ? (
                  <View style={{ marginBottom: 8, justifyContent: "center" }}>
                    <View pointerEvents="none" style={{ position: "absolute", left: 16, zIndex: 1 }}>
                      <SearchIcon size={20} color={c.muted} />
                    </View>
                    <TextInput
                      value={q}
                      onChangeText={setQ}
                      placeholder="Cerca tra i tuoi amici"
                      placeholderTextColor={c.muted}
                      selectionColor={c.brand}
                      accessibilityLabel="Cerca tra i tuoi amici"
                      returnKeyType="search"
                      autoCorrect={false}
                      autoCapitalize="none"
                      autoComplete="off"
                      textContentType="none"
                      style={[font, { height: 48, borderRadius: 24, backgroundColor: c.fill, paddingLeft: 44, paddingRight: 16, fontSize: 16, color: c.ink }]}
                    />
                  </View>
                ) : null}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  accessibilityLabel="Chi riguarda il post"
                  style={{ marginHorizontal: -16 }}
                  contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8, gap: 8 }}
                >
                  {shown.map((u) => {
                    const on = targets.includes(u.id);
                    const disabled = !on && full;
                    return (
                      <Pressable
                        key={u.id}
                        onPress={() => toggle(u.id)}
                        disabled={disabled}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on, disabled }}
                        accessibilityLabel={u.id === me.id ? "Io" : u.displayName}
                        style={({ pressed }) => ({ width: 72, alignItems: "center", gap: 6, paddingVertical: 4, opacity: disabled ? 0.4 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] })}
                      >
                        <View>
                          <Avatar user={u} size={56} style={on ? { boxShadow: `0 0 0 2px ${c.card}, 0 0 0 6px ${c.brand}` } : { opacity: 0.8 }} />
                          {on ? (
                            <View
                              style={{
                                position: "absolute",
                                right: -4,
                                bottom: -4,
                                width: 28,
                                height: 28,
                                borderRadius: 14,
                                backgroundColor: c.brand,
                                alignItems: "center",
                                justifyContent: "center",
                                boxShadow: `0 0 0 2px ${c.card}`,
                              }}
                            >
                              <CheckIcon size={16} color="#fff" strokeWidth={3} />
                            </View>
                          ) : null}
                        </View>
                        <Txt numberOfLines={1} style={{ width: "100%", textAlign: "center", fontSize: 14, fontWeight: on ? "700" : "600", color: on ? c.brandInk : c.muted }}>
                          {u.id === me.id ? "Io" : u.displayName.split(" ")[0]}
                        </Txt>
                      </Pressable>
                    );
                  })}
                  {shown.length === 0 ? <Txt style={{ paddingVertical: 24, color: c.muted }}>Nessun amico con «{q.trim()}».</Txt> : null}
                </ScrollView>
                {noFriends ? (
                  <EmptyState emoji="🤝" title="Ancora nessun amico">
                    Puoi scrivere solo su di te o sui tuoi amici, e a dare aura sono gli amici della persona.{" "}
                    <Txt onPress={() => router.navigate("/amici")} style={{ fontWeight: "600", color: c.brandInk }}>
                      Trova amici
                    </Txt>
                  </EmptyState>
                ) : null}
              </>
            )}
            {touched && errors.target ? <Txt style={{ paddingHorizontal: 4, fontSize: 14, fontWeight: "600", color: c.badInk }}>{errors.target}</Txt> : null}
            <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 12 }}>
              {selfIn ? (
                <>
                  <Txt style={{ paddingHorizontal: 4, fontSize: 14, fontWeight: "600", color: c.muted }}>Aura</Txt>
                  <Txt style={{ marginTop: 4, paddingHorizontal: 4, color: c.muted }}>
                    {multi ? "Ci sei anche tu: chi è nel post non dà aura, la danno gli amici." : "È su di te: non ti dai aura da solo, te la danno i tuoi amici."}
                  </Txt>
                </>
              ) : (
                <>
                  <Txt style={{ marginBottom: 8, paddingHorizontal: 4, fontSize: 14, fontWeight: "600", color: c.muted }}>Quanta aura?</Txt>
                  <AuraPicker key={pickerKey} onChange={setVote} initial={pickerKey === 0 ? (draft?.vote ?? null) : null} />
                  {touched && !vote.ok && !vote.error ? (
                    <Txt style={{ marginTop: 8, textAlign: "center", fontSize: 14, fontWeight: "600", color: c.badInk }}>{errors.vote}</Txt>
                  ) : null}
                </>
              )}
            </View>
          </View>

          {/* 2. Foto o video e cosa è successo: una scheda sola */}
          <View style={[card(c), { flex: 1, marginBottom: 16, padding: 16 }]}>
            <MediaStrip
              pending={upload.isPending ? (upload.variables ?? null) : null}
              queued={queue}
              progress={progress}
              selected={media}
              onPick={onAsset}
              onRemove={onRemove}
            />
            {upload.error ? (
              <View style={{ marginTop: 8 }}>
                <ErrorBox message={upload.error.message} />
              </View>
            ) : null}
            <View
              style={{
                flex: 1,
                marginTop: 12,
                minHeight: 88,
                borderRadius: 16,
                backgroundColor: c.fill,
                boxShadow: (touched || offense) && errors.body ? `0 0 0 2px ${c.bad}` : storyFocused ? "0 0 0 2px rgba(107, 79, 216, 0.4)" : undefined,
              }}
            >
              <TextInput
                value={body}
                onChangeText={setBody}
                onFocus={() => {
                  storyRef.current = true;
                  setStoryFocused(true);
                }}
                onBlur={() => {
                  storyRef.current = false;
                  setStoryFocused(false);
                }}
                maxLength={LIMITS.postBodyMax}
                multiline
                placeholder={names && !selfIn ? `Cosa ${multi ? "hanno" : "ha"} fatto ${names}?` : "Cosa è successo?"}
                placeholderTextColor={c.muted}
                selectionColor={c.brand}
                accessibilityLabel="Cosa è successo?"
                autoComplete="off"
                textContentType="none"
                textAlignVertical="top"
                style={[font, { flex: 1, minHeight: 88, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, fontSize: 16, lineHeight: 26, color: c.ink }]}
              />
              <Txt pointerEvents="none" style={{ position: "absolute", right: 14, bottom: 8, fontSize: 12, color: c.muted, fontVariant: ["tabular-nums"] }}>
                {body.length}/{LIMITS.postBodyMax}
              </Txt>
            </View>
            {(touched || offense) && errors.body ? <Txt style={{ marginTop: 6, paddingHorizontal: 4, fontSize: 14, fontWeight: "600", color: c.badInk }}>{errors.body}</Txt> : null}
            {needsConsent && !((touched || offense) && errors.body) ? (
              <Txt style={{ marginTop: 6, paddingHorizontal: 4, fontSize: 14, color: c.muted }}>
                📸 Con foto o video di {names || "altri"} il post aspetta il loro sì. Se dicono no, esce solo il testo.
              </Txt>
            ) : null}
          </View>

          {create.error ? <ErrorBox message={create.error.message} /> : null}
        </ScrollView>

        {/* «Pubblica» in basso, sotto il pollice, sopra una sfumatura del colore di fondo */}
        <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: bottom, experimental_backgroundImage: `linear-gradient(to top, ${c.canvas} 60%, ${c.canvas}00)` }}>
          <Pressable
            onPress={submit}
            disabled={create.isPending || uploading}
            accessibilityRole="button"
            accessibilityState={{ disabled: create.isPending || uploading, busy: create.isPending }}
            style={({ pressed }) => [
              { height: 56, borderRadius: 28, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
              glassTint,
              { opacity: create.isPending || uploading ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
            ]}
          >
            {create.isPending ? <Spinner size={20} color="#fff" /> : null}
            <Txt style={{ color: "#fff", fontSize: 18, fontWeight: "600" }}>Pubblica</Txt>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      <TopBar title="Nuovo post" back smallTitle bell={false} scrolled={scrolled} />
    </View>
  );
}
