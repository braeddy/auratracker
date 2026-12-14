import { nameAndOthers } from "@shared/people";
import type { AppNotification } from "@shared/types";
import { router } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar, Button, EmptyState, ErrorBox, Spinner, TOP_BAR_HEIGHT, TopBar, Txt } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { enablePush, pushAvailable, usePushState } from "@/lib/push";
import { useMarkRead, useNotifications } from "@/lib/notifications";
import { useOpenProfile } from "@/lib/profile-link";
import { timeAgo, useNow } from "@/lib/time";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { useColors, useWall } from "@/theme/colors";
import { UserName } from "@/components/badges";

/** Nome in grassetto dentro il testo. */
function B({ children }: { children: ReactNode }) {
  return <Txt style={{ fontWeight: "600" }}>{children}</Txt>;
}

/** Icona e testo di ogni notifica: gli stessi di `describe` nella webapp (NotificationsPage). */
function describe(n: AppNotification, meId: string): { icon: string; text: ReactNode } {
  const who = n.actor ? <UserName user={n.actor} /> : "Qualcuno";
  const about = !n.target ? "un amico" : nameAndOthers(n.target.id === meId ? "te" : n.target.displayName, n.othersCount ?? 0);
  switch (n.type) {
    case "post_about_you":
      return { icon: "👀", text: <><B>{who}</B> ha pubblicato un post su di te. Scopri quanta aura ti ha dato!</> };
    case "vote_needed":
      return { icon: "✨", text: <><B>{who}</B> ha scritto un post su <B>{about}</B>: dai la tua aura.</> };
    case "vote_closed":
      return { icon: "🏁", text: <>Votazione chiusa sul post su <B>{about}</B>: guarda il risultato.</> };
    case "friend_request":
      return { icon: "🤝", text: <><B>{who}</B> vuole essere tuo amico. Tocca per accettare.</> };
    case "friend_accepted":
      return { icon: "🎉", text: <><B>{who}</B> ha accettato la tua richiesta: ora vedi i post che lo riguardano e puoi dargli aura.</> };
    case "comment_mention":
      return { icon: "💬", text: <><B>{who}</B> ti ha citato in un commento.</> };
    case "media_consent":
      return { icon: "📸", text: <><B>{who}</B> vuole pubblicare un post su di te con foto o video. Tocca per approvare o rifiutare.</> };
  }
}

/**
 * Notifiche, come /notifiche della webapp: si apre dalla campanella sopra le schede. Aprendola le notifiche
 * diventano lette (la campanella si azzera), ma quelle nuove restano evidenziate per tutta la visita. Un tocco su un
 * post porta alla Home, che scorre fino a lui; le amicizie aprono Amici o il profilo. Tirando giù si aggiorna.
 */
export default function NotificationsScreen() {
  const c = useColors();
  const wall = useWall();
  const me = useCurrentUser();
  const insets = useSafeAreaInsets();
  const openProfile = useOpenProfile();
  const list = useNotifications();
  const { mutate: markRead } = useMarkRead();
  const [scrolled, setScrolled] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;
  const { refreshControl, scrollProps } = usePullRefresh(() => list.refetch(), top);
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const now = useNow();

  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const unreadKey = items.filter((n) => !n.read).map((n) => n.id).join(",");
  useEffect(() => {
    if (!unreadKey) return;
    const ids = unreadKey.split(",");
    markRead(undefined, { onSuccess: () => setFresh((prev) => new Set([...prev, ...ids])) });
  }, [unreadKey, markRead]);
  const isNew = (n: AppNotification) => !n.read || fresh.has(n.id);

  function open(n: AppNotification) {
    if (n.type === "friend_request") router.navigate("/amici");
    else if (n.type === "friend_accepted") {
      if (n.actor) openProfile(n.actor.id);
      else router.navigate("/amici");
    }
    // la menzione sta nei commenti: si apre la pagina del post (dalla webapp 2.18.0)
    else if ((n.type === "comment_mention" || n.type === "media_consent") && n.postId) router.push(`/p/${n.postId}`);
    // il post nuovo si guarda nella Home, che scorre fino a lui (come nella webapp dalla 2.7.0)
    else if (n.postId) router.dismissTo({ pathname: "/", params: { post: n.postId } });
  }

  return (
    <View style={[{ flex: 1 }, wall]}>
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
        refreshControl={refreshControl}
        {...scrollProps((e) => setScrolled(e.nativeEvent.contentOffset.y > 2))}
        scrollEventThrottle={32}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        ListHeaderComponent={
          <>
            <Txt accessibilityRole="header" style={{ fontSize: 34, lineHeight: 42, fontWeight: "800", letterSpacing: -0.85, paddingBottom: 12 }}>
              Notifiche
            </Txt>
            <PushNotice />
          </>
        }
        renderItem={({ item: n, index }) => {
          const d = describe(n, me.id);
          const first = index === 0;
          const last = index === items.length - 1;
          const avatarUser = n.actor ?? n.target;
          return (
            <Pressable
              onPress={() => open(n)}
              accessibilityRole="button"
              accessibilityLabel={isNew(n) ? "Nuova" : undefined}
              style={({ pressed }) => ({
                minHeight: 64,
                flexDirection: "row",
                alignItems: "flex-start",
                gap: 12,
                paddingHorizontal: 16,
                paddingVertical: 12,
                backgroundColor: pressed ? c.fill : c.card,
                borderTopWidth: first ? 0 : 1,
                borderTopColor: c.line,
                borderTopLeftRadius: first ? 16 : 0,
                borderTopRightRadius: first ? 16 : 0,
                borderBottomLeftRadius: last ? 16 : 0,
                borderBottomRightRadius: last ? 16 : 0,
              })}
            >
              <View>
                {avatarUser ? (
                  <Avatar user={avatarUser} size={44} />
                ) : (
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.fill, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontSize: 22 }}>✨</Text>
                  </View>
                )}
                <Text style={{ position: "absolute", right: -6, bottom: -4, fontSize: 16 }}>{d.icon}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt style={{ lineHeight: 22, fontWeight: isNew(n) ? "600" : "400" }}>{d.text}</Txt>
                <Txt style={{ marginTop: 2, fontSize: 14, color: c.muted }}>{timeAgo(n.createdAt, now)}</Txt>
              </View>
              {isNew(n) ? <View style={{ marginTop: 8, width: 10, height: 10, borderRadius: 5, backgroundColor: c.brand }} /> : null}
            </Pressable>
          );
        }}
        ListEmptyComponent={
          list.isPending ? (
            <View style={{ alignItems: "center", paddingVertical: 40 }}>
              <Spinner />
            </View>
          ) : list.isError ? (
            <ErrorBox message={list.error.message} onRetry={() => void list.refetch()} />
          ) : (
            <EmptyState emoji="🔔" title="Nessuna notifica">
              Qui vedrai i post su di te, le foto da approvare, i post sui tuoi amici e le richieste di amicizia.
            </EmptyState>
          )
        }
        ListFooterComponent={
          list.isFetchingNextPage ? (
            <View style={{ alignItems: "center", paddingVertical: 16 }}>
              <Spinner />
            </View>
          ) : list.isFetchNextPageError ? (
            <View style={{ marginTop: 12 }}>
              <ErrorBox message="Non sono riuscito a caricare altre notifiche." onRetry={() => void list.fetchNextPage()} />
            </View>
          ) : undefined
        }
      />
      <TopBar title="Notifiche" back bell={false} smallTitle={scrolled} scrolled={scrolled} />
    </View>
  );
}

/** «Vuoi saperlo anche ad app chiusa?» (dalla 0.22.0, come la webapp): solo finché le notifiche del telefono sono spente. */
function PushNotice() {
  const c = useColors();
  const state = usePushState();
  const enable = useMutation({ mutationFn: enablePush });
  if (state !== "off" || !pushAvailable) return null;
  return (
    <View style={{ marginBottom: 12, borderRadius: 16, backgroundColor: c.card, padding: 16, gap: 12 }}>
      <Txt style={{ fontWeight: "600" }}>Vuoi saperlo anche ad app chiusa?</Txt>
      <Txt style={{ color: c.muted }}>Ricevi un avviso quando si parla della tua aura.</Txt>
      <Button title="Attiva le notifiche" loading={enable.isPending} onPress={() => enable.mutate()} />
      {enable.error ? <ErrorBox message={enable.error.message} /> : null}
    </View>
  );
}
