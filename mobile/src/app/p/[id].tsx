import { joinNames } from "@shared/people";
import { offenseError } from "@shared/moderation";
import { canShareStory } from "@shared/story";
import { LIMITS } from "@shared/schemas";
import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
  type ViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Comments } from "@/components/comments";
import { ArchiveIcon, FlagIcon, MoreIcon, PencilIcon, ShareIcon } from "@/components/icons";
import { Sheet } from "@/components/admin-ui";
import type { VoteEntry } from "@shared/types";
import { MediaConsentBox, RemoveMediaBox } from "@/components/media-consent";
import { QuietButton, ReportSheet } from "@/components/report-sheet";
import { StorySheet } from "@/components/story-sheet";
import { showToast } from "@/components/toast";
import {
  AuraNumber,
  GiveArea,
  PostHeader,
  PostMedia,
  ReactionBar,
} from "@/components/post-card";
import {
  Avatar,
  Button,
  ErrorBox,
  heroSurface,
  Section,
  Spinner,
  TOP_BAR_HEIGHT,
  TopBar,
  Txt,
} from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import {
  useArchivePost,
  useDeletePost,
  useEditPost,
  useGivers,
  usePost,
} from "@common/posts";
import { markMentionsSeen, markPostSeen } from "@common/notifications";
import { useOpenProfile } from "@/lib/profile-link";
import { commentKeys } from "@common/social";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { font, hero, useColors, useWall } from "@/theme/colors";
import { UserName } from "@/components/badges";

/**
 * Pagina del post (PostPage della webapp): nel riquadro scuro persone, autore e aura portata; sotto il testo,
 * la foto o il video, la tua aura (modulo già aperto), le reazioni; poi chi ha dato aura, i commenti e,
 * per chi l'ha scritto, «Modifica descrizione» (dalla 0.15.0), «Archivia post» (dalla 0.14.0) e «Elimina post». Si apre sopra le schede, senza la barra in basso.
 */
export default function PostScreen() {
  const { id = "", commenti } = useLocalSearchParams<{
    id: string;
    commenti?: string;
  }>();
  const c = useColors();
  const wall = useWall();
  const me = useCurrentUser();
  const openProfile = useOpenProfile();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const post = usePost(id);
  const givers = useGivers(id);
  const remove = useDeletePost();
  const archive = useArchivePost();
  // togliere foto e video da un post già uscito: l'autore o chi è nel post (dalla 0.19.0)
  // modificare la descrizione (dalla 0.15.0): solo l'autore, nel riquadro del testo
  const edit = useEditPost();
  const [draft, setDraft] = useState<string | null>(null);
  const [editorFocused, setEditorFocused] = useState(false);
  const editorY = useRef(0);
  const [scrolled, setScrolled] = useState(false);
  // segnalare il post (dalla 0.11.0): non il proprio
  const [reporting, setReporting] = useState(false);
  // il post come immagine per le storie (dalla 0.33.0)
  const [sharing, setSharing] = useState(false);
  // segnalare l'aura data da qualcuno (dalla 0.14.0)
  const [reportingVote, setReportingVote] = useState<{
    id: string;
    name: string;
  } | null>(null);
  // il foglio del «…» di «Chi ha dato aura» (dalla 0.26.0)
  const [pickingVote, setPickingVote] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  // la riga del campo commento, finché ha il fuoco, e dove è arrivato lo scroll
  const commentRow = useRef<ViewInstance | null>(null);
  const scrollY = useRef(0);

  // Scrivendo un commento il campo resta subito sopra la tastiera (dalla 0.16.1). Prima qui si faceva
  // `scrollToEnd`: la pagina andava fino in fondo (sotto i commenti c'è lo spazio aggiunto arrivando dall'icona,
  // le azioni dell'autore e il margine della tastiera) e il campo spariva sopra lo schermo. Ora si misura la riga
  // del campo e si scorre solo di quanto serve, in su o in giù.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", (e) => {
      const row = commentRow.current;
      if (!row) return;
      row.measureInWindow((_x, y, _w, h) => {
        const keyboardTop = e.endCoordinates.screenY;
        const below = y + h + 12 - keyboardTop;
        const above = insets.top + TOP_BAR_HEIGHT + 8 - y;
        const delta = below > 0 ? below : above > 0 ? -above : 0;
        if (delta !== 0) scroll.current?.scrollTo({ y: Math.max(0, scrollY.current + delta), animated: true });
      });
    });
    return () => sub.remove();
  }, [insets.top]);

  // Dall'icona dei commenti del feed (`?commenti=1`, dalla 0.13.4) la pagina si apre già sui commenti, subito sotto
  // la barra. Post, «Chi ha dato aura», foto e commenti arrivano in momenti diversi e spostano o allungano la pagina:
  // la posizione si rimette a ogni cambio di misura, finché le misure restano ferme per 1,5 s (al massimo 8 s)
  // o finché non si trascina col dito.
  const commentsY = useRef<number | null>(null);
  const followComments = useRef(commenti === "1");
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jumpToComments = () => {
    if (!followComments.current || commentsY.current === null) return;
    scroll.current?.scrollTo({
      y: Math.max(0, commentsY.current - insets.top - TOP_BAR_HEIGHT - 8),
      animated: false,
    });
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => (followComments.current = false), 1500);
  };
  useEffect(() => {
    if (!followComments.current) return;
    const cap = setTimeout(() => (followComments.current = false), 8000);
    return () => {
      clearTimeout(cap);
      if (settle.current) clearTimeout(settle.current);
    };
  }, []);

  // aperto il post, le sue notifiche sono lette
  const loaded = post.isSuccess && !post.isPlaceholderData;
  useEffect(() => {
    if (loaded) {
      markPostSeen(qc, id);
      markMentionsSeen(qc, id);
    }
  }, [loaded, id, qc]);

  const top = insets.top + TOP_BAR_HEIGHT;
  // tirando giù: il post, chi ha dato aura e i commenti
  const { refreshControl, scrollProps } = usePullRefresh(
    () =>
      Promise.all([
        post.refetch(),
        givers.refetch(),
        qc.refetchQueries({ queryKey: commentKeys.list(id) }),
      ]),
    top,
  );
  const p = post.data;
  // l'aura degli altri si può segnalare (dalla 0.14.0): dispetti, accordi, quantità esagerate
  const canReportVote = (v: VoteEntry) =>
    v.user.id !== me.id && v.value !== "0" && p?.status === "open";
  const reportable = (givers.data ?? []).filter(canReportVote);

  function confirmDelete() {
    if (!p) return;
    const msg =
      p.auraTotal !== "0"
        ? `L'aura che ha portato a ${joinNames(p.people.map((u) => u.displayName))} viene tolta, insieme a commenti e reazioni. Non si può annullare.\n\nSe vuoi solo nasconderlo, archivialo: l'aura resta.`
        : "Spariscono anche commenti e reazioni. Non si può annullare.\n\nSe vuoi solo nasconderlo, archivialo.";
    Alert.alert("Eliminare il post?", msg, [
      { text: "Annulla", style: "cancel" },
      {
        text: "Elimina",
        style: "destructive",
        onPress: () =>
          remove.mutate(p.id, {
            onSuccess: () =>
              router.canGoBack() ? router.back() : router.replace("/"),
          }),
      },
    ]);
  }

  // archiviare invece di eliminare (dalla 0.14.0): il post sparisce per gli altri, l'aura resta
  function setArchived(archived: boolean) {
    if (!p) return;
    archive.mutate(
      { postId: p.id, archived },
      {
        onSuccess: () =>
          showToast({
            message: archived
              ? "Post archiviato: ora lo vedi solo tu, nel profilo sotto «Archiviati»."
              : "Post rimesso nel profilo: lo vedono di nuovo tutti.",
          }),
      },
    );
  }

  const canEdit =
    !!p && p.author.id === me.id && p.status === "open" && !p.archived && !p.seasonClosed;
  // in attesa del sì sulle foto il testo serve, nel caso il post esca senza (dalla 0.19.0)
  const hasMedia = !!p?.imageUrl && !p.awaiting;
  const draftEmpty = draft !== null && draft.trim() === "" && !hasMedia;
  const draftOffense = draft !== null ? offenseError(draft) : undefined;
  function startEdit() {
    if (!p) return;
    edit.reset();
    setDraft(p.body);
    // il riquadro del testo sta in alto: ci si torna, sopra la tastiera
    scroll.current?.scrollTo({
      y: Math.max(0, editorY.current - 24),
      animated: true,
    });
  }
  function saveDraft() {
    if (!p || draft === null || draftEmpty) return;
    if (draft.trim() === p.body) return setDraft(null);
    edit.mutate(
      { postId: p.id, body: draft },
      {
        onSuccess: () => {
          setDraft(null);
          Keyboard.dismiss();
          showToast({ message: "Descrizione aggiornata." });
        },
      },
    );
  }
  function cancelEdit() {
    setDraft(null);
    edit.reset();
    Keyboard.dismiss();
  }

  const total = p ? BigInt(p.auraTotal) : 0n;
  const heroNumber = Math.min(60, width * 0.15);

  return (
    <View style={[{ flex: 1 }, wall]}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{
          paddingTop: top,
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 24,
        }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
        refreshControl={refreshControl}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        {...scrollProps(
          (e) => {
            scrollY.current = e.nativeEvent.contentOffset.y;
            setScrolled(e.nativeEvent.contentOffset.y > 2);
          },
          () => (followComments.current = false),
        )}
        onContentSizeChange={jumpToComments}
        scrollEventThrottle={32}
      >
        {post.isPending ? (
          <View style={{ alignItems: "center", paddingVertical: 60 }}>
            <Spinner />
          </View>
        ) : post.isError ? (
          <ErrorBox
            message={post.error.message}
            onRetry={() => void post.refetch()}
          />
        ) : p ? (
          <>
            {p.hidden ? (
              <View
                accessibilityRole="summary"
                style={{
                  marginBottom: 16,
                  flexDirection: "row",
                  alignItems: "flex-start",
                  gap: 12,
                  borderRadius: 16,
                  backgroundColor: c.card,
                  padding: 16,
                }}
              >
                <View style={{ marginTop: 2 }}>
                  <ArchiveIcon size={20} color={c.muted} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt style={{ fontWeight: "600" }}>Post archiviato</Txt>
                  <Txt style={{ color: c.muted, lineHeight: 22 }}>
                    Lo vedi solo tu. L'aura che ha portato resta, ma nessuno può
                    darne altra.
                  </Txt>
                </View>
              </View>
            ) : null}
            <View style={[heroSurface, { marginBottom: 24 }]}>
              <PostHeader post={p} onDark linkNames />
              {p.awaiting ? (
                <View style={{ marginTop: 20 }}>
                  <Txt style={{ color: hero.muted }}>In attesa</Txt>
                  <Txt style={{ marginTop: 4, fontSize: heroNumber, lineHeight: heroNumber * 1.15 }}>⏳</Txt>
                  <Txt style={{ marginTop: 12, color: hero.muted }}>
                    Esce quando chi è nel post decide su foto e video.
                  </Txt>
                </View>
              ) : (
              <View style={{ marginTop: 20 }}>
                <Txt style={{ color: hero.muted }}>
                  {total >= 0n ? "Aura guadagnata" : "Aura persa"}
                </Txt>
                <AuraNumber
                  value={p.auraTotal}
                  up={hero.upInk}
                  down={hero.downInk}
                  style={{
                    marginTop: 4,
                    fontSize: heroNumber,
                    lineHeight: heroNumber * 1.05,
                    letterSpacing: -heroNumber * 0.035,
                    ...(total === 0n ? { color: "#fff" } : null),
                  }}
                />
                <Txt style={{ marginTop: 12, color: hero.muted }}>
                  {p.giversCount === 0 ? (
                    "Nessuno ha ancora dato aura."
                  ) : (
                    <>
                      data da{" "}
                      <Txt style={{ color: "#fff", fontWeight: "600" }}>
                        {p.giversCount}{" "}
                        {p.giversCount === 1 ? "amico" : "amici"}
                      </Txt>
                    </>
                  )}
                </Txt>
              </View>
              )}
            </View>

            <View onLayout={(e) => (editorY.current = e.nativeEvent.layout.y)}>
              <Section>
                <View
                  style={{
                    borderRadius: 16,
                    backgroundColor: c.card,
                    padding: 16,
                    gap: 16,
                  }}
                >
                  {draft !== null ? (
                    <View>
                      <View
                        style={{
                          borderRadius: 16,
                          backgroundColor: c.fill,
                          boxShadow: draftEmpty
                            ? `0 0 0 2px ${c.bad}`
                            : editorFocused
                              ? "0 0 0 2px rgba(107, 79, 216, 0.4)"
                              : undefined,
                        }}
                      >
                        <TextInput
                          value={draft}
                          onChangeText={setDraft}
                          onFocus={() => setEditorFocused(true)}
                          onBlur={() => setEditorFocused(false)}
                          autoFocus
                          maxLength={LIMITS.postBodyMax}
                          multiline
                          placeholder={
                            hasMedia
                              ? "Aggiungi una descrizione (facoltativa)"
                              : "Cosa è successo?"
                          }
                          placeholderTextColor={c.muted}
                          selectionColor={c.brand}
                          accessibilityLabel="Descrizione del post"
                          autoComplete="off"
                          textContentType="none"
                          textAlignVertical="top"
                          style={[
                            font,
                            {
                              minHeight: 112,
                              paddingHorizontal: 16,
                              paddingTop: 12,
                              paddingBottom: 24,
                              fontSize: 16,
                              lineHeight: 26,
                              color: c.ink,
                            },
                          ]}
                        />
                        <Txt
                          pointerEvents="none"
                          style={{
                            position: "absolute",
                            right: 14,
                            bottom: 8,
                            fontSize: 12,
                            color: c.muted,
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {draft.length}/{LIMITS.postBodyMax}
                        </Txt>
                      </View>
                      {draftOffense ? (
                        <Txt style={{ marginTop: 6, paddingHorizontal: 4, fontSize: 14, fontWeight: "600", color: c.badInk }}>{draftOffense}</Txt>
                      ) : null}
                      {draftEmpty ? (
                        <Txt
                          style={{
                            marginTop: 6,
                            paddingHorizontal: 4,
                            fontSize: 14,
                            fontWeight: "600",
                            color: c.badInk,
                          }}
                        >
                          {p.awaiting
                            ? "Scrivi cosa è successo: se le foto non vengono approvate, il post esce solo con il testo."
                            : "Scrivi cosa è successo: il post non ha foto né video."}
                        </Txt>
                      ) : null}
                      {edit.error ? (
                        <View style={{ marginTop: 8 }}>
                          <ErrorBox message={edit.error.message} />
                        </View>
                      ) : null}
                      <View
                        style={{ marginTop: 12, flexDirection: "row", gap: 8 }}
                      >
                        <Button
                          variant="secondary"
                          title="Annulla"
                          onPress={cancelEdit}
                          style={{
                            flex: 1,
                            minHeight: 44,
                            paddingHorizontal: 16,
                          }}
                        />
                        <Button
                          title="Salva"
                          loading={edit.isPending}
                          disabled={draftEmpty || !!draftOffense}
                          onPress={saveDraft}
                          style={{
                            flex: 1,
                            minHeight: 44,
                            paddingHorizontal: 16,
                          }}
                        />
                      </View>
                    </View>
                  ) : p.body ? (
                    <Txt selectable style={{ lineHeight: 26 }}>
                      {p.body}
                    </Txt>
                  ) : null}
                  {p.imageUrl ? (
                    <View style={{ marginTop: -12 }}>
                      <PostMedia post={p} />
                    </View>
                  ) : null}
                  <MediaConsentBox post={p} />
                  <GiveArea post={p} primary />
                  <View
                    style={{
                      borderTopWidth: 1,
                      borderTopColor: c.line,
                      paddingTop: 12,
                    }}
                  >
                    <ReactionBar post={p} wrap />
                  </View>
                </View>
                {canShareStory(p, me.id) ? (
                  <Button
                    title="Condividi"
                    variant="secondary"
                    icon={<ShareIcon size={20} color={c.ink} />}
                    onPress={() => setSharing(true)}
                    style={{ marginTop: 12 }}
                  />
                ) : null}
              </Section>
              <StorySheet visible={sharing} post={p} meId={me.id} onClose={() => setSharing(false)} />
            </View>

            {p.awaiting ? null : (
            <Section
              title="Chi ha dato aura"
              action={
                reportable.length > 0 ? (
                  <Pressable
                    onPress={() => setPickingVote(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Segnala l'aura data da qualcuno"
                    hitSlop={8}
                    style={({ pressed }) => ({
                      width: 36,
                      height: 36,
                      marginVertical: -7,
                      borderRadius: 18,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: pressed ? c.fill : undefined,
                    })}
                  >
                    <MoreIcon size={20} color={c.muted} />
                  </Pressable>
                ) : null
              }
            >
              {givers.isPending ? <Spinner /> : null}
              {givers.isError ? (
                <ErrorBox
                  message={givers.error.message}
                  onRetry={() => void givers.refetch()}
                />
              ) : null}
              {givers.data?.length === 0 ? (
                <Txt style={{ paddingHorizontal: 4, color: c.muted }}>
                  Ancora nessuno.
                </Txt>
              ) : null}
              {givers.data && givers.data.length > 0 ? (
                <View
                  style={{
                    borderRadius: 16,
                    backgroundColor: c.card,
                    overflow: "hidden",
                  }}
                >
                  {givers.data.map((v, i) => {
                    // l'aura degli altri si può segnalare (dalla 0.14.0): dispetti, accordi, quantità esagerate
                    const canReport = canReportVote(v);
                    return (
                      <View
                        key={v.user.id}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          borderTopWidth: i ? 1 : 0,
                          borderTopColor: c.line,
                        }}
                      >
                        <Pressable
                          onPress={() => openProfile(v.user.id)}
                          // dalla 0.26.0 niente bandierina nella riga (i numeri restano in colonna): si segnala
                          // tenendo premuto o dal «…» nel titolo
                          onLongPress={
                            canReport
                              ? () =>
                                  setReportingVote({
                                    id: v.user.id,
                                    name: v.user.displayName,
                                  })
                              : undefined
                          }
                          delayLongPress={400}
                          accessibilityRole="link"
                          accessibilityHint={
                            canReport
                              ? "Tieni premuto per segnalare l'aura"
                              : undefined
                          }
                          accessibilityActions={
                            canReport
                              ? [{ name: "longpress", label: "Segnala l'aura" }]
                              : undefined
                          }
                          onAccessibilityAction={() =>
                            canReport &&
                            setReportingVote({
                              id: v.user.id,
                              name: v.user.displayName,
                            })
                          }
                          style={({ pressed }) => ({
                            flex: 1,
                            minWidth: 0,
                            minHeight: 56,
                            paddingLeft: 16,
                            paddingRight: 16,
                            paddingVertical: 12,
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 12,
                            backgroundColor: pressed ? c.fill : undefined,
                          })}
                        >
                          <Avatar user={v.user} size={36} />
                          <Txt
                            style={{ flex: 1, minWidth: 0, fontWeight: "600" }}
                          >
                            <UserName user={v.user} />
                            {/* le reazioni della stessa persona (dalla 0.17.0) */}
                            {v.reactions && v.reactions.length > 0 ? (
                              <Txt style={{ fontWeight: "400" }}>
                                {"  "}
                                {v.reactions.join(" ")}
                              </Txt>
                            ) : null}
                          </Txt>
                          <AuraNumber
                            value={v.value}
                            style={{
                              maxWidth: "55%",
                              textAlign: "right",
                              fontSize: 18,
                            }}
                          />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </Section>
            )}

            <View
              // arrivando dall'icona dei commenti, con pochi commenti la pagina finirebbe prima: i commenti non
              // potrebbero salire fin sotto la barra
              style={
                commenti === "1"
                  ? {
                      minHeight:
                        height -
                        insets.top -
                        TOP_BAR_HEIGHT -
                        insets.bottom -
                        32,
                    }
                  : undefined
              }
              onLayout={(e) => {
                commentsY.current = e.nativeEvent.layout.y;
                jumpToComments();
              }}
            >
              <Comments
                post={p}
                canModerate={p.author.id === me.id}
                onInputFocus={(row) => (commentRow.current = row)}
                onInputBlur={() => (commentRow.current = null)}
              />
            </View>

            {p.author.id === me.id ? (
              <Section>
                {remove.error || archive.error ? (
                  <View style={{ marginBottom: 8 }}>
                    <ErrorBox
                      message={(remove.error ?? archive.error)?.message ?? ""}
                    />
                  </View>
                ) : null}
                {/* modificare la descrizione (dalla 0.15.0): persone, foto e aura restano */}
                {canEdit && draft === null ? (
                  <Button
                    variant="secondary"
                    title={
                      p.body
                        ? "Modifica descrizione"
                        : "Aggiungi una descrizione"
                    }
                    icon={<PencilIcon size={20} color={c.ink} />}
                    onPress={startEdit}
                    style={{ marginBottom: 8 }}
                  />
                ) : null}
                {p.awaiting ? null : (
                  <Button
                    variant="secondary"
                    title={p.hidden ? "Rimetti nel profilo" : "Archivia post"}
                    icon={<ArchiveIcon size={20} color={c.ink} />}
                    loading={archive.isPending}
                    onPress={() => setArchived(!p.hidden)}
                    style={{ marginBottom: 8 }}
                  />
                )}
                {/* l'autore può togliere foto e video dal suo post già uscito, anche solo alcune (dalla 0.19.0) */}
                {p.canRemoveMedia ? <RemoveMediaBox post={p} style={{ marginBottom: 8 }} /> : null}
                <Button
                  variant="danger"
                  title="Elimina post"
                  loading={remove.isPending}
                  onPress={confirmDelete}
                />
              </Section>
            ) : (
              <View style={{ alignItems: "center", marginTop: 4 }}>
                {/* chi è nel post può togliere foto e video quando vuole, non il post (dalla 0.19.0) */}
                {p.canRemoveMedia ? <RemoveMediaBox post={p} style={{ alignSelf: "stretch", marginBottom: 8 }} /> : null}
                <QuietButton
                  label="Segnala il post"
                  icon={(color) => <FlagIcon size={20} color={color} />}
                  onPress={() => setReporting(true)}
                />
              </View>
            )}
            <ReportSheet
              target={
                reporting
                  ? { kind: "post", id: p.id, name: p.author.displayName }
                  : null
              }
              onClose={() => setReporting(false)}
            />
            <Sheet
              visible={pickingVote}
              title="Segnala l'aura di…"
              onClose={() => setPickingVote(false)}
            >
              <View
                style={{
                  borderRadius: 16,
                  backgroundColor: c.card,
                  overflow: "hidden",
                }}
              >
                {reportable.map((v, i) => (
                  <Pressable
                    key={v.user.id}
                    onPress={() => {
                      setPickingVote(false);
                      // due fogli insieme su iOS: il secondo si apre quando il primo è sceso
                      setTimeout(
                        () =>
                          setReportingVote({
                            id: v.user.id,
                            name: v.user.displayName,
                          }),
                        450,
                      );
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Segnala l'aura data da ${v.user.displayName}`}
                    style={({ pressed }) => ({
                      minHeight: 56,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      paddingHorizontal: 16,
                      paddingVertical: 8,
                      borderTopWidth: i > 0 ? 1 : 0,
                      borderTopColor: c.line,
                      backgroundColor: pressed ? c.fill : "transparent",
                    })}
                  >
                    <Avatar user={v.user} size={40} />
                    <Txt
                      numberOfLines={1}
                      style={{ flex: 1, minWidth: 0, fontWeight: "600" }}
                    >
                      <UserName user={v.user} />
                    </Txt>
                    <AuraNumber value={v.value} style={{ fontSize: 18 }} />
                  </Pressable>
                ))}
              </View>
            </Sheet>
            <ReportSheet
              target={
                reportingVote
                  ? {
                      kind: "vote",
                      id: reportingVote.id,
                      postId: p.id,
                      name: reportingVote.name,
                    }
                  : null
              }
              onClose={() => setReportingVote(null)}
            />
          </>
        ) : null}
      </ScrollView>
      <TopBar title="Post" back titleInBar bell={false} scrolled={scrolled} />
    </View>
  );
}
