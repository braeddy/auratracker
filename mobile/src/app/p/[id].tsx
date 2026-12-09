import { joinNames } from "@shared/people";
import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Keyboard, Pressable, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Comments } from "@/components/comments";
import { FlagIcon } from "@/components/icons";
import { QuietButton, ReportSheet } from "@/components/report-sheet";
import { AuraNumber, GiveArea, PostHeader, PostMedia, ReactionBar } from "@/components/post-card";
import { Avatar, Button, ErrorBox, heroSurface, Section, Spinner, TOP_BAR_HEIGHT, TopBar, Txt } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useDeletePost, useGivers, usePost } from "@/lib/feed";
import { markMentionsSeen, markPostSeen } from "@/lib/notifications";
import { useOpenProfile } from "@/lib/profile-link";
import { commentsKey } from "@/lib/social";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { hero, useColors, useWall } from "@/theme/colors";

/**
 * Pagina del post (PostPage della webapp): nel riquadro scuro persone, autore e aura portata; sotto il testo,
 * la foto o il video, la tua aura (modulo già aperto), le reazioni; poi chi ha dato aura, i commenti e,
 * per chi l'ha scritto, «Elimina post». Si apre sopra le schede, senza la barra in basso.
 */
export default function PostScreen() {
  const { id = "", commenti } = useLocalSearchParams<{ id: string; commenti?: string }>();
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
  const [scrolled, setScrolled] = useState(false);
  // segnalare il post (dalla 0.11.0): non il proprio
  const [reporting, setReporting] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const commentFocused = useRef(false);

  // scrivendo un commento il campo resta sopra la tastiera (la ScrollView da sola non ci scorre)
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => {
      if (commentFocused.current) scroll.current?.scrollToEnd({ animated: true });
    });
    return () => sub.remove();
  }, []);

  // Dall'icona dei commenti del feed (`?commenti=1`, dalla 0.13.4) la pagina si apre già sui commenti, subito sotto
  // la barra. Post, «Chi ha dato aura», foto e commenti arrivano in momenti diversi e spostano o allungano la pagina:
  // la posizione si rimette a ogni cambio di misura, finché le misure restano ferme per 1,5 s (al massimo 8 s)
  // o finché non si trascina col dito.
  const commentsY = useRef<number | null>(null);
  const followComments = useRef(commenti === "1");
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jumpToComments = () => {
    if (!followComments.current || commentsY.current === null) return;
    scroll.current?.scrollTo({ y: Math.max(0, commentsY.current - insets.top - TOP_BAR_HEIGHT - 8), animated: false });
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
  const { refreshControl, scrollProps } = usePullRefresh(() => Promise.all([post.refetch(), givers.refetch(), qc.refetchQueries({ queryKey: commentsKey(id) })]), top);
  const p = post.data;

  function confirmDelete() {
    if (!p) return;
    const msg =
      p.auraTotal !== "0"
        ? `L'aura che ha portato a ${joinNames(p.people.map((u) => u.displayName))} viene tolta, insieme a commenti e reazioni. Non si può annullare.`
        : "Spariscono anche commenti e reazioni. Non si può annullare.";
    Alert.alert("Eliminare il post?", msg, [
      { text: "Annulla", style: "cancel" },
      {
        text: "Elimina",
        style: "destructive",
        onPress: () => remove.mutate(p.id, { onSuccess: () => (router.canGoBack() ? router.back() : router.replace("/")) }),
      },
    ]);
  }

  const total = p ? BigInt(p.auraTotal) : 0n;
  const heroNumber = Math.min(60, width * 0.15);

  return (
    <View style={[{ flex: 1 }, wall]}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
        refreshControl={refreshControl}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        {...scrollProps(
          (e) => setScrolled(e.nativeEvent.contentOffset.y > 2),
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
          <ErrorBox message={post.error.message} onRetry={() => void post.refetch()} />
        ) : p ? (
          <>
            <View style={[heroSurface, { marginBottom: 24 }]}>
              <PostHeader post={p} onDark linkNames />
              <View style={{ marginTop: 20 }}>
                <Txt style={{ color: hero.muted }}>{total >= 0n ? "Aura guadagnata" : "Aura persa"}</Txt>
                <AuraNumber
                  value={p.auraTotal}
                  up={hero.upInk}
                  down={hero.downInk}
                  style={{ marginTop: 4, fontSize: heroNumber, lineHeight: heroNumber * 1.05, letterSpacing: -heroNumber * 0.035, ...(total === 0n ? { color: "#fff" } : null) }}
                />
                <Txt style={{ marginTop: 12, color: hero.muted }}>
                  {p.giversCount === 0 ? (
                    "Nessuno ha ancora dato aura."
                  ) : (
                    <>
                      data da{" "}
                      <Txt style={{ color: "#fff", fontWeight: "600" }}>
                        {p.giversCount} {p.giversCount === 1 ? "amico" : "amici"}
                      </Txt>
                    </>
                  )}
                </Txt>
              </View>
            </View>

            <Section>
              <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16, gap: 16 }}>
                {p.body ? (
                  <Txt selectable style={{ lineHeight: 26 }}>
                    {p.body}
                  </Txt>
                ) : null}
                {p.imageUrl ? (
                  <View style={{ marginTop: -12 }}>
                    <PostMedia post={p} />
                  </View>
                ) : null}
                <GiveArea post={p} primary />
                <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: 12 }}>
                  <ReactionBar post={p} />
                </View>
              </View>
            </Section>

            <Section title="Chi ha dato aura">
              {givers.isPending ? <Spinner /> : null}
              {givers.isError ? <ErrorBox message={givers.error.message} onRetry={() => void givers.refetch()} /> : null}
              {givers.data?.length === 0 ? <Txt style={{ paddingHorizontal: 4, color: c.muted }}>Ancora nessuno.</Txt> : null}
              {givers.data && givers.data.length > 0 ? (
                <View style={{ borderRadius: 16, backgroundColor: c.card, overflow: "hidden" }}>
                  {givers.data.map((v, i) => (
                    <Pressable
                      key={v.user.id}
                      onPress={() => openProfile(v.user.id)}
                      accessibilityRole="link"
                      style={({ pressed }) => ({
                        minHeight: 56,
                        paddingHorizontal: 16,
                        paddingVertical: 12,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        borderTopWidth: i ? 1 : 0,
                        borderTopColor: c.line,
                        backgroundColor: pressed ? c.fill : undefined,
                      })}
                    >
                      <Avatar user={v.user} size={36} />
                      <Txt style={{ flex: 1, minWidth: 0, fontWeight: "600" }}>{v.user.displayName}</Txt>
                      <AuraNumber value={v.value} style={{ maxWidth: "55%", textAlign: "right", fontSize: 18 }} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </Section>

            <View
              // arrivando dall'icona dei commenti, con pochi commenti la pagina finirebbe prima: i commenti non
              // potrebbero salire fin sotto la barra
              style={commenti === "1" ? { minHeight: height - insets.top - TOP_BAR_HEIGHT - insets.bottom - 32 } : undefined}
              onLayout={(e) => {
                commentsY.current = e.nativeEvent.layout.y;
                jumpToComments();
              }}
            >
              <Comments
                post={p}
                canModerate={p.author.id === me.id}
                onInputFocus={() => (commentFocused.current = true)}
                onInputBlur={() => (commentFocused.current = false)}
              />
            </View>

            {p.author.id === me.id ? (
              <Section>
                {remove.error ? (
                  <View style={{ marginBottom: 8 }}>
                    <ErrorBox message={remove.error.message} />
                  </View>
                ) : null}
                <Button variant="danger" title="Elimina post" loading={remove.isPending} onPress={confirmDelete} />
              </Section>
            ) : (
              <View style={{ alignItems: "center", marginTop: 4 }}>
                <QuietButton label="Segnala il post" icon={(color) => <FlagIcon size={20} color={color} />} onPress={() => setReporting(true)} />
              </View>
            )}
            <ReportSheet target={reporting ? { kind: "post", id: p.id, name: p.author.displayName } : null} onClose={() => setReporting(false)} />
          </>
        ) : null}
      </ScrollView>
      <TopBar title="Post" back smallTitle bell={false} scrolled={scrolled} />
    </View>
  );
}
