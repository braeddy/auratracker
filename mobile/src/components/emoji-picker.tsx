import { EMOJI_GROUPS } from "@shared/emoji";
import { File, Paths } from "expo-file-system";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/theme/colors";
import { ClockIcon, CloseIcon } from "./icons";
import { Txt } from "./ui";

const RECENT_MAX = 24;
const recentFile = () => new File(Paths.document, "emoji-recenti.json");

function readRecent(): string[] {
  try {
    const f = recentFile();
    if (!f.exists) return [];
    const v: unknown = JSON.parse(f.textSync());
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function saveRecent(emoji: string) {
  try {
    const f = recentFile();
    if (!f.exists) f.create();
    f.write(JSON.stringify([emoji, ...readRecent().filter((e) => e !== emoji)].slice(0, RECENT_MAX)));
  } catch {
    // pazienza: le recenti servono solo a fare prima
  }
}

const COLUMNS = 8;

/**
 * Pannello delle emoji (EmojiPicker della webapp, dalla 0.17.0): una «tastiera delle emoji» dell'app che sale dal basso,
 * senza aprire la tastiera normale. Né iOS né Android permettono di aprire da un'app solo la tastiera emoji di sistema.
 * Gruppi come sulla tastiera, più le usate di recente (salvate sul telefono).
 */
export function EmojiPicker({ visible, selected, onPick, onClose }: { visible: boolean; selected: ReadonlySet<string>; onPick: (emoji: string) => void; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [recent, setRecent] = useState<string[]>([]);
  const [group, setGroup] = useState<string | null>(null);

  const tabs = [...(recent.length > 0 ? [{ id: "recenti", label: "Usate di recente", icon: "", emojis: recent }] : []), ...EMOJI_GROUPS];
  const current = tabs.find((t) => t.id === group) ?? tabs[0]!;
  const panelWidth = Math.min(width, 520);
  const cell = Math.floor((panelWidth - 24) / COLUMNS);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onShow={() => {
        const r = readRecent();
        setRecent(r);
        setGroup(r.length > 0 ? "recenti" : EMOJI_GROUPS[0]!.id);
      }}
    >
      <View style={{ flex: 1, justifyContent: "flex-end", alignItems: "center" }}>
        <Pressable onPress={onClose} accessibilityLabel="Chiudi" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.35)" }} />
        <View
          accessibilityViewIsModal
          style={{
            width: panelWidth,
            height: Math.min(440, height * 0.6) + insets.bottom,
            paddingBottom: insets.bottom,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            backgroundColor: c.canvas,
            overflow: "hidden",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 20, paddingRight: 8, paddingTop: 10 }}>
            <Txt accessibilityRole="header" style={{ flex: 1, fontSize: 18, fontWeight: "800" }}>
              {current.label}
            </Txt>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Chiudi" style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.fill : "transparent" })}>
              <CloseIcon size={20} color={c.muted} />
            </Pressable>
          </View>
          <ScrollView key={current.id} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 8, flexDirection: "row", flexWrap: "wrap" }}>
            {current.emojis.map((e) => {
              const on = selected.has(e);
              return (
                <Pressable
                  key={e}
                  onPress={() => {
                    saveRecent(e);
                    onPick(e);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={e}
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => ({
                    width: cell,
                    height: cell,
                    borderRadius: 12,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: on ? c.brandSoft : pressed ? c.fill : "transparent",
                    boxShadow: on ? `inset 0 0 0 2px ${c.brand}` : undefined,
                    transform: [{ scale: pressed ? 0.9 : 1 }],
                  })}
                >
                  <Text style={{ fontSize: Math.min(28, cell * 0.62) }}>{e}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {/* i gruppi in basso, come sulla tastiera delle emoji */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, borderTopWidth: 1, borderTopColor: c.line }} contentContainerStyle={{ paddingHorizontal: 8, paddingVertical: 6, gap: 2 }}>
            {tabs.map((t) => {
              const on = t.id === current.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setGroup(t.id)}
                  accessibilityRole="tab"
                  accessibilityLabel={t.label}
                  accessibilityState={{ selected: on }}
                  style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.fill : "transparent", opacity: on ? 1 : 0.6 }}
                >
                  {t.icon ? <Text style={{ fontSize: 20 }}>{t.icon}</Text> : <ClockIcon size={20} color={c.ink} />}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
