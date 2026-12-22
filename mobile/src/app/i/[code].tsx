import type { InviteInfo } from "@shared/types";
import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { UserName } from "@/components/badges";
import { FriendAction } from "@/components/friend-action";
import { Avatar, Button, ErrorBox, Spinner, Txt, Wordmark } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { savePendingInvite } from "@/lib/pending-invite";
import { useInvite } from "@common/invites";
import { useColors } from "@/theme/colors";

const HINT: Record<NonNullable<InviteInfo["friendship"]> | "guest", string> = {
  guest: "Crea il tuo account per aggiungerti agli amici e iniziare a darvi aura.",
  none: "Aggiungi questa persona: quando accetta, potete darvi aura.",
  incoming: "Ti ha già mandato una richiesta di amicizia.",
  outgoing: "Richiesta inviata: ora manca solo il suo sì.",
  friends: "Siete già amici.",
  self: "È il tuo link d'invito: mandalo a chi vuoi aggiungere.",
};

/** Il link d'invito auratracker.it/i/<codice> (dall'app 0.32.0, InvitePage della webapp): si apre anche senza accesso. */
export default function InviteScreen() {
  const { code = "" } = useLocalSearchParams<{ code: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const invite = useInvite(code, user?.id ?? null);
  const data = invite.data;
  // l'invito si riapre da solo dopo l'accesso (PendingInvite in _layout)
  const enter = (href: "/register" | "/accedi") => {
    if (data) savePendingInvite(code);
    router.replace(href);
  };
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 16, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }}>
      <View style={{ alignItems: "center", marginBottom: 24 }}>
        <Wordmark size={36} />
      </View>
      {data ? (
        <View style={{ alignItems: "center", borderRadius: 16, backgroundColor: c.card, paddingHorizontal: 16, paddingVertical: 24 }}>
          <Avatar user={data.user} size={88} />
          <Txt accessibilityRole="header" style={{ marginTop: 12, fontSize: 20, fontWeight: "700", textAlign: "center" }}>
            <UserName user={data.user} />
          </Txt>
          <Txt style={{ color: c.muted }}>@{data.user.username}</Txt>
          {data.friendship === null ? <Txt style={{ marginTop: 12, fontWeight: "600" }}>ti ha invitato su AuraTracker</Txt> : null}
          <Txt style={{ marginTop: 12, maxWidth: 320, color: c.muted, textAlign: "center" }}>{HINT[data.friendship ?? "guest"]}</Txt>
          {data.friendship && data.friendship !== "self" && data.friendship !== "friends" ? (
            <View style={{ marginTop: 16 }}>
              <FriendAction user={data.user} status={data.friendship} />
            </View>
          ) : null}
        </View>
      ) : invite.isError ? (
        <ErrorBox message={invite.error.message} onRetry={() => void invite.refetch()} />
      ) : (
        <View style={{ alignItems: "center", paddingVertical: 40 }}>
          <Spinner size={28} />
        </View>
      )}
      <View style={{ marginTop: 16, gap: 8 }}>
        {user ? (
          <Button title="Vai alla Home" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
        ) : (
          <>
            <Button title="Crea il tuo account" onPress={() => enter("/register")} />
            <Button title="Ho già un account" variant="secondary" onPress={() => enter("/accedi")} />
          </>
        )}
      </View>
    </ScrollView>
  );
}
