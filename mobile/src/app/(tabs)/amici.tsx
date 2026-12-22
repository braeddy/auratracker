import { joinNames } from "@shared/people";
import type { FriendSuggestion } from "@shared/types";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Platform, Pressable, ScrollView, Share, TextInput, View, type ScrollViewInstance } from "react-native";
import { useScrollToTop } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FriendAction } from "@/components/friend-action";
import { FriendRow, RowList } from "@/components/friend-row";
import { CloseIcon } from "@/components/icons";
import { showToast } from "@/components/toast";
import { EmptyState, ErrorBox, Section, Spinner, TOP_BAR_HEIGHT, TopBar, Txt, useTabBarSpace } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { friendKeys, readHiddenSuggestions, saveHiddenSuggestions, useFriends, useFriendSuggestions, useUserSearch } from "@common/friends";
import { inviteText, useInviteUrl } from "@common/invites";
import { onTabRefresh } from "@/lib/home-refresh";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { font, useColors } from "@/theme/colors";

const SHOWN_AT_FIRST = 5;

/**
 * Amici (FriendsPage della webapp): ricerca per nome o @username, «Invita un amico», richieste ricevute,
 * «Persone che potresti conoscere», i tuoi amici e le richieste inviate. Durante la ricerca solo i risultati.
 * Tirando giù si aggiorna tutto (amici, richieste, suggeriti e risultati della ricerca), come la Home.
 */
export default function FriendsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const [scrolled, setScrolled] = useState(false);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const search = useUserSearch(term);
  const friends = useFriends();
  const searching = term.trim().replace(/^@/, "").length >= 2;
  const qc = useQueryClient();

  const top = insets.top + TOP_BAR_HEIGHT;
  // tirando giù: amici, richieste, suggeriti e ricerche (friendKeys.all), con la rotellina per almeno REFRESH_MIN_MS
  const { refresh, refreshControl, scrollProps } = usePullRefresh(() => qc.refetchQueries({ queryKey: friendKeys.all, type: "active" }), top);
  // tocco su «Amici» quando sei già qui: torna in cima e aggiorna, come la Home (dalla 0.23.0)
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroller);
  useEffect(() => onTabRefresh("amici", () => void refresh()), [refresh]);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: tabBarSpace }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT, bottom: tabBarSpace }}
        refreshControl={refreshControl}
        {...scrollProps((e) => setScrolled(e.nativeEvent.contentOffset.y > 2))}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
      >
        <Section>
          <View style={{ justifyContent: "center" }}>
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Cerca per nome o @username"
              placeholderTextColor={c.muted}
              selectionColor={c.brand}
              accessibilityLabel="Cerca persone"
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              autoComplete="off"
              textContentType="none"
              style={[font, { height: 52, borderRadius: 26, backgroundColor: c.card, paddingLeft: 20, paddingRight: 48, fontSize: 17, color: c.ink }]}
            />
            {q ? (
              <Pressable
                onPress={() => setQ("")}
                accessibilityRole="button"
                accessibilityLabel="Cancella la ricerca"
                style={{ position: "absolute", right: 4, width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
              >
                <CloseIcon size={20} color={c.muted} />
              </Pressable>
            ) : null}
          </View>
        </Section>

        {!searching ? (
          <Section>
            <RowList>
              <ShareAppRow />
            </RowList>
          </Section>
        ) : null}

        {searching ? (
          <Section title="Risultati">
            {search.isPending ? <Spinner color={c.brandInk} /> : null}
            {search.isError ? <ErrorBox message={search.error.message} onRetry={() => void search.refetch()} /> : null}
            {search.data?.length === 0 ? <Txt style={{ paddingHorizontal: 4, color: c.muted }}>Nessuno trovato con «{term.trim()}».</Txt> : null}
            {search.data && search.data.length > 0 ? (
              <RowList>
                {search.data.map((r) => (
                  <FriendRow key={r.user.id} user={r.user} action={<FriendAction user={r.user} status={r.status} />} />
                ))}
              </RowList>
            ) : null}
          </Section>
        ) : (
          <>
            {friends.isPending ? <Spinner color={c.brandInk} /> : null}
            {friends.isError ? <ErrorBox message={friends.error.message} onRetry={() => void friends.refetch()} /> : null}
            {friends.data && friends.data.incoming.length > 0 ? (
              <Section title={`Richieste ricevute · ${friends.data.incoming.length}`}>
                <RowList>
                  {friends.data.incoming.map((u) => (
                    <FriendRow key={u.id} user={u} action={<FriendAction user={u} status="incoming" />} />
                  ))}
                </RowList>
              </Section>
            ) : null}
            {friends.data ? <Suggestions /> : null}
            {friends.data ? (
              <Section title={friends.data.friends.length ? `I tuoi amici · ${friends.data.friends.length}` : "I tuoi amici"}>
                {friends.data.friends.length === 0 ? (
                  <EmptyState emoji="🤝" title="Ancora nessun amico">
                    Cerca qualcuno qui sopra e mandagli una richiesta: nella Home vedrai i post che lo riguardano e potrai dargli aura.
                  </EmptyState>
                ) : (
                  <RowList>
                    {friends.data.friends.map((u) => (
                      <FriendRow key={u.id} user={u} action={<FriendAction user={u} status="friends" />} />
                    ))}
                  </RowList>
                )}
              </Section>
            ) : null}
            {friends.data && friends.data.outgoing.length > 0 ? (
              <Section title="Richieste inviate">
                <RowList>
                  {friends.data.outgoing.map((u) => (
                    <FriendRow key={u.id} user={u} action={<FriendAction user={u} status="outgoing" />} />
                  ))}
                </RowList>
              </Section>
            ) : null}
          </>
        )}
      </ScrollView>
      <TopBar title="Amici" titleInBar scrolled={scrolled} />
    </View>
  );
}

/** Perché te lo suggeriamo: gli amici in comune (con qualche nome). */
function reason(s: FriendSuggestion) {
  const names = s.mutualFriends.map((u) => u.displayName.split(" ")[0]!);
  const others = s.mutualCount - names.length;
  if (others > 0) names.push(others === 1 ? "un altro" : `altri ${others}`);
  return `In comune: ${joinNames(names)}`;
}

/** «Persone che potresti conoscere»: amici di amici; la × li nasconde solo su questo telefono. */
function Suggestions() {
  const c = useColors();
  const suggestions = useFriendSuggestions();
  const [hidden, setHidden] = useState(readHiddenSuggestions);
  const [all, setAll] = useState(false);
  const list = (suggestions.data ?? []).filter((s) => !hidden.includes(s.user.id));
  if (list.length === 0) return null;
  const hide = (id: string) => {
    const next = [...hidden, id].slice(-200);
    setHidden(next);
    saveHiddenSuggestions(next);
  };
  const shown = all ? list : list.slice(0, SHOWN_AT_FIRST);
  return (
    <Section title="Persone che potresti conoscere">
      <RowList>
        {shown.map((s) => (
          <FriendRow
            key={s.user.id}
            user={s.user}
            detail={reason(s)}
            action={
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Pressable
                  onPress={() => hide(s.user.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Non suggerire più ${s.user.displayName}`}
                  style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, marginRight: -4, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.fill : "transparent" })}
                >
                  <CloseIcon size={18} color={c.muted} />
                </Pressable>
                <FriendAction user={s.user} status="none" />
              </View>
            }
          />
        ))}
      </RowList>
      {list.length > SHOWN_AT_FIRST ? (
        <Pressable onPress={() => setAll((v) => !v)} accessibilityRole="button" style={{ marginTop: 8, minHeight: 44, justifyContent: "center", paddingHorizontal: 4, alignSelf: "flex-start" }}>
          <Txt style={{ fontWeight: "600", color: c.brandInk }}>{all ? "Mostra meno" : `Mostra altri ${list.length - SHOWN_AT_FIRST}`}</Txt>
        </Pressable>
      ) : null}
    </Section>
  );
}

/** Riga «Invita un amico» (ShareAppRow della webapp), con il foglio di condivisione del telefono. */
function ShareAppRow() {
  const c = useColors();
  const me = useCurrentUser();
  const url = useInviteUrl(me.id);
  const text = inviteText(me.username);
  const share = () =>
    // su iPhone il link va a parte (anteprima nel foglio), su Android sta nel messaggio
    Share.share(Platform.OS === "ios" ? { message: text, url } : { message: `${text} ${url}`, title: "AuraTracker" }).catch(() =>
      showToast({ message: "Non riesco a condividere il link. Riprova." }),
    );
  return (
    <Pressable
      onPress={() => void share()}
      accessibilityRole="button"
      style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pressed ? c.fill : "transparent" })}
    >
      <View style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}>
        <Txt style={{ fontSize: 22 }}>📣</Txt>
      </View>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontSize: 16, fontWeight: "600" }}>Invita un amico</Txt>
        <Txt style={{ fontSize: 14, color: c.muted }}>Con il tuo link ti aggiungono subito</Txt>
      </View>
    </Pressable>
  );
}
