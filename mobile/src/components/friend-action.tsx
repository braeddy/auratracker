import type { FriendStatus, UserPublic } from "@shared/types";
import { Alert, Pressable, View } from "react-native";
import { CloseIcon } from "@/components/icons";
import { showToast } from "@/components/toast";
import { Txt } from "@/components/ui";
import { useFriendAction } from "@common/friends";
import { useColors } from "@/theme/colors";

function Pill({ label, color, background, disabled, onPress }: { label: string; color: string; background?: string; disabled?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => ({
        minHeight: 44,
        borderRadius: 22,
        paddingHorizontal: 16,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: background ?? (pressed ? c.badSoft : "transparent"),
        opacity: disabled ? 0.5 : 1,
        transform: [{ scale: pressed ? 0.95 : 1 }],
      })}
    >
      <Txt style={{ color, fontSize: 15, fontWeight: "600" }}>{label}</Txt>
    </Pressable>
  );
}

/** Il pulsante a destra della riga, secondo lo stato dell'amicizia (come ActionButton della webapp). */
export function FriendAction({ user, status }: { user: UserPublic; status: FriendStatus }) {
  const c = useColors();
  const act = useFriendAction();
  const busy = act.isPending;
  const run = (action: "add" | "remove", message: string) =>
    act.mutate({ userId: user.id, action }, { onSuccess: () => showToast({ message }), onError: (e) => showToast({ message: e.message }) });

  if (status === "friends")
    return (
      <Pill
        label="Rimuovi"
        color={c.badInk}
        disabled={busy}
        onPress={() =>
          Alert.alert(`Rimuovere ${user.displayName} dagli amici?`, undefined, [
            { text: "Annulla", style: "cancel" },
            { text: "Rimuovi", style: "destructive", onPress: () => run("remove", "Amico rimosso") },
          ])
        }
      />
    );
  if (status === "outgoing") return <Pill label="Inviata · Annulla" color={c.muted} background={c.inkSoft} disabled={busy} onPress={() => run("remove", "Richiesta annullata")} />;
  if (status === "incoming")
    return (
      <View style={{ flexDirection: "row", gap: 4 }}>
        <Pressable
          onPress={() => run("remove", "Richiesta rifiutata")}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={`Rifiuta ${user.displayName}`}
          style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.fill : "transparent", opacity: busy ? 0.5 : 1 })}
        >
          <CloseIcon size={20} color={c.muted} />
        </Pressable>
        <Pill label="Accetta" color="#fff" background={c.brand} disabled={busy} onPress={() => run("add", `Ora tu e ${user.displayName.split(" ")[0]} siete amici`)} />
      </View>
    );
  return <Pill label="Aggiungi" color="#fff" background={c.brand} disabled={busy} onPress={() => run("add", "Richiesta inviata")} />;
}
