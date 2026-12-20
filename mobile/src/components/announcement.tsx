import { ANNOUNCEMENT } from "@shared/announcement";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { CloseIcon } from "./icons";
import { Txt } from "./ui";
import { isAnnouncementSeen, markAnnouncementSeen } from "@common/announcement";
import { useColors } from "@/theme/colors";

/**
 * L'annuncio delle novità importanti in cima alla Home (dall'app 0.24.0), come Announcement della webapp e con lo
 * stesso testo (`src/shared/announcement.ts`). Compare finché non lo chiudi con la croce o non tocchi il
 * collegamento, poi mai più su questo telefono (`lib/announcement.ts`).
 */
export function Announcement() {
  const c = useColors();
  const [hidden, setHidden] = useState(isAnnouncementSeen);
  if (hidden) return null;
  const close = () => {
    markAnnouncementSeen();
    setHidden(true);
  };
  return (
    <View style={{ borderRadius: 16, backgroundColor: c.brandSoft, padding: 16, paddingRight: 56 }}>
      <Pressable
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel="Chiudi l'annuncio"
        style={({ pressed }) => ({ position: "absolute", top: 8, right: 8, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.9 : 1 }] })}
      >
        <CloseIcon size={20} color={c.brandInk} />
      </Pressable>
      <Txt style={{ fontSize: 14, fontWeight: "600", color: c.brandInk }}>Novità ✨</Txt>
      <Txt accessibilityRole="header" style={{ marginTop: 4, fontSize: 18, lineHeight: 24, fontWeight: "700" }}>
        {ANNOUNCEMENT.title}
      </Txt>
      <View style={{ marginTop: 8, gap: 4 }}>
        {ANNOUNCEMENT.items.map((item) => (
          <Txt key={item} style={{ fontSize: 16, lineHeight: 22 }}>
            {item}
          </Txt>
        ))}
      </View>
      <Pressable
        onPress={() => {
          close();
          router.navigate(ANNOUNCEMENT.link.to);
        }}
        accessibilityRole="link"
        style={({ pressed }) => ({ marginTop: 12, minHeight: 44, justifyContent: "center", alignSelf: "flex-start", opacity: pressed ? 0.6 : 1 })}
      >
        <Txt style={{ fontSize: 16, fontWeight: "600", color: c.brandInk }}>{ANNOUNCEMENT.link.label}</Txt>
      </Pressable>
    </View>
  );
}
