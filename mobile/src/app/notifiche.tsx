import { formatFull } from "@shared/aura";
import { groupByPeriod } from "@shared/notifications";
import { nameAndOthers } from "@shared/people";
import type { AppNotification } from "@shared/types";
import { router } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FlatList, Pressable, Text, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar, Button, EmptyState, ErrorBox, Spinner, TOP_BAR_HEIGHT, TopBar, Txt } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { enablePush, pushAvailable, usePushState } from "@/lib/push";
import { useFriendAction } from "@common/friends";
import { useMarkRead, useNotificationTodo, useNotifications } from "@common/notifications";
import { useOpenProfile } from "@/lib/profile-link";
import { timeAgo, useNow } from "@/lib/time";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { useColors, useWall } from "@/theme/colors";
import { UserName } from "@/components/badges";

/** Nome in grassetto dentro il testo. */
function B({ children }: { children: ReactNode }) {
  return <Txt style={{ fontWeight: "600" }}>{children}</Txt>;
}

/** Icona e testo di una riga di «Attività»: gli stessi di `describe` nella webapp (NotificationsPage, dalla 2.30.0). */
function describe(n: AppNotification, meId: string, c: ReturnType<typeof useColors>): { icon: string; text: ReactNode } {
  const who = n.actor ? <UserName user={n.actor} /> : "Qualcuno";
  const about = !n.target ? "un amico" : nameAndOthers(n.target.id === meId ? "te" : n.target.displayName, n.othersCount ?? 0);
  switch (n.type) {
    case "post_about_you":
      return { icon: "👀", text: <><B>{who}</B> ha scritto un post su di te.</> };
    case "vote_needed":
      if (n.outcome === "voted" && n.myAura) {
        const color = n.myAura.startsWith("-") ? c.downInk : c.upInk;
        return {
          icon: "✨",
          text: <>Hai dato <Txt style={{ fontWeight: "600", color, fontVariant: ["tabular-nums"] }}>{formatFull(n.myAura, true)}</Txt> al post su <B>{about}</B>.</>,
        };
      }
      return { icon: "✨", text: <><B>{who}</B> ha scritto un post su <B>{about}</B>.</> };
    case "vote_closed":
      return { icon: "🏁", text: <>Votazione chiusa sul post su <B>{about}</B>: guarda il risultato.</> };
    case "friend_request":
      return { icon: "🤝", text: <><B>{who}</B> ti ha chiesto l'amicizia.</> };
    case "friend_accepted":
      return { icon: "🎉", text: <><B>{who}</B> ha accettato la tua richiesta.</> };
    case "comment_mention":
      return { icon: "💬", text: <><B>{who}</B> ti ha citato in un commento.</> };
    case "comment_like":
      return { icon: "❤️", text: <>A <B>{who}</B> piace il tuo commento.</> };
    case "media_consent":
      if (n.outcome === "approved") return { icon: "📸", text: <>Hai approvato le foto di <B>{who}</B>.</> };
      if (n.outcome === "rejected") return { icon: "📸", text: <>Hai rifiutato le foto di <B>{who}</B>.</> };
      if (n.outcome === "expired") return { icon: "📸", text: <>Le foto di <B>{who}</B> non sono uscite: nessuna risposta in 7 giorni.</> };
      return { icon: "📸", text: <><B>{who}</B> ha chiesto di pubblicare foto su di te.</> };
    default:
      // un tipo nuovo che questa versione non conosce ancora: niente crash, una riga generica
      return { icon: "🔔", text: <>Novità da <B>{who}</B>.</> };
  }
}

/** Le righe della lista: titoli delle sezioni, voci di «Da fare» e notifiche di «Attività». */
type Row =
  | { kind: "header"; key: string; title: string; count?: number }
  | { kind: "todo" | "item"; key: string; n: AppNotification; first: boolean; last: boolean };

function NotifAvatar({ n, icon }: { n: AppNotification; icon: string }) {
  const c = useColors();
  const avatarUser = n.actor ?? n.target;
  return (
    <View>
      {avatarUser ? (
        <Avatar user={avatarUser} size={44} />
      ) : (
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.fill, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 22 }}>✨</Text>
        </View>
      )}
      <Text style={{ position: "absolute", right: -6, bottom: -4, fontSize: 16 }}>{icon}</Text>
    </View>
  );
}

/** Bordi e angoli di una riga dentro il suo riquadro (prima e ultima arrotondate). */
function rowShape(first: boolean, last: boolean, line: string): ViewStyle {
  return {
    borderTopWidth: first ? 0 : 1,
    borderTopColor: line,
    borderTopLeftRadius: first ? 16 : 0,
    borderTopRightRadius: first ? 16 : 0,
    borderBottomLeftRadius: last ? 16 : 0,
    borderBottomRightRadius: last ? 16 : 0,
  };
}

/** Pulsante piccolo a pillola delle voci di «Da fare». */
function SmallButton({ title, onPress, primary, loading, disabled, style }: { title: string; onPress: () => void; primary?: boolean; loading?: boolean; disabled?: boolean; style?: ViewStyle }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        {
          minHeight: 44,
          borderRadius: 999,
          paddingHorizontal: 16,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: primary ? c.brand : c.inkSoft,
          opacity: disabled ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        style,
      ]}
    >
      {loading ? <Spinner size={18} color={primary ? "#fff" : c.ink} /> : <Txt style={{ fontWeight: "600", color: primary ? "#fff" : c.ink }}>{title}</Txt>}
    </Pressable>
  );
}

/** Una voce di «Da fare»: cosa ti chiedono e il pulsante per farlo subito (come TodoRow nella webapp). */
function TodoRow({ n, first, last, meId, now, onOpen }: { n: AppNotification; first: boolean; last: boolean; meId: string; now: number; onOpen: (n: AppNotification) => void }) {
  const c = useColors();
  const friend = useFriendAction();
  const who = n.actor ? <UserName user={n.actor} /> : "Qualcuno";
  const about = !n.target ? "un amico" : nameAndOthers(n.target.id === meId ? "te" : n.target.displayName, n.othersCount ?? 0);
  const [icon, text]: [string, ReactNode] =
    n.type === "friend_request"
      ? ["🤝", <><B>{who}</B> vuole essere tuo amico.</>]
      : n.type === "media_consent"
        ? ["📸", <><B>{who}</B> vuole pubblicare foto su di te.</>]
        : ["✨", <>Post di <B>{who}</B> su <B>{about}</B>.</>];
  const answer = (action: "add" | "remove") => n.actor && friend.mutate({ userId: n.actor.id, action });
  const time = <Txt style={{ marginTop: 2, fontSize: 14, color: c.muted }}>{timeAgo(n.createdAt, now)}</Txt>;
  const box: ViewStyle = { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: c.card, ...rowShape(first, last, c.line) };

  // Richiesta d'amicizia: si risponde da qui, con i due pulsanti sotto il testo
  if (n.type === "friend_request") {
    return (
      <View style={[box, { alignItems: "flex-start" }]}>
        <Pressable onPress={() => onOpen(n)} accessibilityRole="button" accessibilityLabel="Apri gli amici">
          <NotifAvatar n={n} icon={icon} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt style={{ lineHeight: 22 }}>{text}</Txt>
          {time}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <SmallButton title="Rifiuta" style={{ flex: 1 }} disabled={friend.isPending} onPress={() => answer("remove")} />
            <SmallButton title="Accetta" primary style={{ flex: 1 }} disabled={friend.isPending} loading={friend.isPending && friend.variables?.action === "add"} onPress={() => answer("add")} />
          </View>
        </View>
      </View>
    );
  }

  // Foto e aura: le foto si guardano prima di decidere, l'aura si dà dal post
  return (
    <View style={[box, { alignItems: "center" }]}>
      <Pressable onPress={() => onOpen(n)} accessibilityRole="button" style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <NotifAvatar n={n} icon={icon} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt style={{ lineHeight: 22 }}>{text}</Txt>
          {time}
        </View>
      </Pressable>
      <SmallButton title={n.type === "media_consent" ? "Guarda" : "Dai aura"} primary onPress={() => onOpen(n)} />
    </View>
  );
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
  const todo = useNotificationTodo();
  const { mutate: markRead } = useMarkRead();
  const [scrolled, setScrolled] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;
  const { refreshControl, scrollProps } = usePullRefresh(() => Promise.all([list.refetch(), todo.refetch()]), top);
  const all = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const now = useNow();

  // In cima «Da fare» (quello che aspetta una risposta), poi «Attività» divisa per periodo (dalla 0.26.0)
  const rows = useMemo(() => {
    const out: Row[] = [];
    const todoItems = todo.data ?? [];
    if (todoItems.length) {
      out.push({ kind: "header", key: "h-todo", title: "Da fare", count: todoItems.length });
      todoItems.forEach((n, i) => out.push({ kind: "todo", key: `t-${n.id}`, n, first: i === 0, last: i === todoItems.length - 1 }));
    }
    for (const g of groupByPeriod(all.filter((n) => !n.todo), now)) {
      out.push({ kind: "header", key: `h-${g.period}`, title: g.period });
      g.items.forEach((n, i) => out.push({ kind: "item", key: n.id, n, first: i === 0, last: i === g.items.length - 1 }));
    }
    return out;
  }, [todo.data, all, now]);

  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const unreadKey = all.filter((n) => !n.read).map((n) => n.id).join(",");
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
    else if ((n.type === "comment_mention" || n.type === "comment_like" || n.type === "media_consent") && n.postId) router.push(`/p/${n.postId}`);
    // il post nuovo si guarda nella Home, che scorre fino a lui (come nella webapp dalla 2.7.0)
    else if (n.postId) router.dismissTo({ pathname: "/", params: { post: n.postId } });
  }

  return (
    <View style={[{ flex: 1 }, wall]}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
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
            <PushNotice />
          </>
        }
        renderItem={({ item: r }) => {
          if (r.kind === "header") {
            return (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, paddingTop: r.key === rows[0]?.key ? 4 : 20, paddingBottom: 8 }}>
                <Txt accessibilityRole="header" style={{ fontSize: 18, fontWeight: "700" }}>
                  {r.title}
                </Txt>
                {r.count ? (
                  <View style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, backgroundColor: c.brand, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ color: "#fff", fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{r.count}</Text>
                  </View>
                ) : null}
              </View>
            );
          }
          if (r.kind === "todo") return <TodoRow n={r.n} first={r.first} last={r.last} meId={me.id} now={now} onOpen={open} />;
          const n = r.n;
          const d = describe(n, me.id, c);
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
                ...rowShape(r.first, r.last, c.line),
              })}
            >
              <NotifAvatar n={n} icon={d.icon} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt style={{ lineHeight: 22, fontWeight: isNew(n) ? "600" : "400" }}>{d.text}</Txt>
                <Txt style={{ marginTop: 2, fontSize: 14, color: c.muted }}>{timeAgo(n.createdAt, now)}</Txt>
              </View>
              {isNew(n) ? <View style={{ marginTop: 8, width: 10, height: 10, borderRadius: 5, backgroundColor: c.brand }} /> : null}
            </Pressable>
          );
        }}
        ListEmptyComponent={
          list.isPending || todo.isPending ? (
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
      <TopBar title="Notifiche" back titleInBar bell={false} scrolled={scrolled} />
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
