import type { UserPublic } from "@shared/types";
import { isValidElement, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useOpenProfile } from "@/lib/profile-link";
import { useColors } from "@/theme/colors";
import { Avatar, Txt } from "./ui";
import { UserName } from "./badges";

/**
 * Riga di una persona con la sua foto profilo (FriendRow della webapp): `detail` prende il posto dell'@username.
 * Un tocco su foto e nome apre il profilo (dalla 0.6.0); i pulsanti a destra restano separati.
 */
export function FriendRow({ user, action, detail }: { user: UserPublic; action?: ReactNode; detail?: ReactNode }) {
  const c = useColors();
  const openProfile = useOpenProfile();
  return (
    <View style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
      <Pressable
        onPress={() => openProfile(user.id)}
        accessibilityRole="link"
        accessibilityLabel={`Profilo di ${user.displayName}`}
        style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.6 : 1 })}
      >
        <Avatar user={user} size={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt style={{ fontSize: 16, fontWeight: "600" }}>
            <UserName user={user} />
          </Txt>
          <Txt style={{ fontSize: 14, color: c.muted }}>{detail ?? `@${user.username}`}</Txt>
        </View>
      </Pressable>
      {action}
    </View>
  );
}

/** Elenco su sfondo bianco con le righe divise da un filo (RowList della webapp). */
export function RowList({ children }: { children: ReactNode }) {
  const c = useColors();
  const items = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  return (
    <View style={{ borderRadius: 16, backgroundColor: c.card, overflow: "hidden" }}>
      {items.map((child, i) => (
        <View key={isValidElement(child) && child.key != null ? child.key : i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: c.line } : undefined}>
          {child}
        </View>
      ))}
    </View>
  );
}
