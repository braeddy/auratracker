import { endsInLabel } from "@shared/seasons";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { ChevronRightIcon } from "./icons";
import { heroSurface, Txt } from "./ui";
import { useSeasonStatus } from "@common/seasons";
import { useNow } from "@/lib/time";
import { hero, useColors } from "@/theme/colors";

/**
 * In cima alla Home (dall'app 0.23.0), come SeasonBanner della webapp: il bilancio della stagione appena finita
 * finché non lo apri, oppure, nell'ultima settimana, quanto manca alla fine.
 */
export function SeasonBanner() {
  const c = useColors();
  const status = useSeasonStatus();
  const now = useNow();
  const s = status.data;
  if (!s) return null;
  if (s.unseenRecap) {
    const r = s.unseenRecap;
    return (
      <Pressable onPress={() => router.push(`/stagione/${r.id}`)} accessibilityRole="link" style={({ pressed }) => [heroSurface, { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, paddingTop: 16, borderRadius: 24, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
        <Txt style={{ fontSize: 36, lineHeight: 42 }}>{r.emoji}</Txt>
        <View style={{ flex: 1 }}>
          <Txt style={{ color: "#fff", fontSize: 17, fontWeight: "800" }}>{`${r.name} è finita!`}</Txt>
          <Txt style={{ color: hero.muted, fontSize: 14 }}>Guarda com'è andata la tua stagione.</Txt>
        </View>
        <ChevronRightIcon size={20} color="#fff" />
      </Pressable>
    );
  }
  if (s.finalWeek && s.season.endsAt !== null) {
    return (
      <Pressable onPress={() => router.navigate("/classifica")} accessibilityRole="link" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 24, backgroundColor: c.card, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
        <Txt style={{ fontSize: 28, lineHeight: 34 }}>🔥</Txt>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontSize: 16, fontWeight: "700" }}>{`Settimana finale di ${s.season.name}`}</Txt>
          <Txt style={{ fontSize: 14, color: c.muted }}>{`${endsInLabel(s.season.endsAt, now)}: poi l'aura riparte da zero.`}</Txt>
        </View>
        <ChevronRightIcon size={20} color={c.muted} />
      </Pressable>
    );
  }
  return null;
}
