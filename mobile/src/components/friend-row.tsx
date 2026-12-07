import type { UserPublic } from "@shared/types";
import { isValidElement, type ReactNode } from "react";
import { View } from "react-native";
import { useColors } from "@/theme/colors";
import { Avatar, Txt } from "./ui";

/**
 * Riga di una persona con la sua foto profilo (FriendRow della webapp): `detail` prende il posto dell'@username.
 * Nella webapp un tocco apre il profilo: nell'app i profili degli altri arrivano con la fase 5.
 */
export function FriendRow({ user, action, detail }: { user: UserPublic; action?: ReactNode; detail?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
      <Avatar user={user} size={48} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt style={{ fontSize: 16, fontWeight: "600" }}>{user.displayName}</Txt>
        <Txt style={{ fontSize: 14, color: c.muted }}>{detail ?? `@${user.username}`}</Txt>
      </View>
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
