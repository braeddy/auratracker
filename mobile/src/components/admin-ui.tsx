import { isValidElement, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import { useColors } from "@/theme/colors";
import { Spinner, Txt } from "./ui";

/**
 * I pezzi comuni della dashboard admin dell'app (dalla 0.9.0). Rispetto alla pagina della webapp, dove tutto sta
 * aperto in una colonna, qui ogni sezione mostra una cosa alla volta e i dettagli si aprono in un foglio (`Sheet`).
 */

export function Loading() {
  return (
    <View style={{ alignItems: "center", paddingVertical: 40 }}>
      <Spinner />
    </View>
  );
}

/** Pastiglia da toccare (chipClass della webapp): viola pieno quando è scelta. */
export function Chip({ label, on, onPress, a11y }: { label: string; on: boolean; onPress: () => void; a11y?: string }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ selected: on }}
      style={({ pressed }) => ({
        minHeight: 40,
        justifyContent: "center",
        borderRadius: 999,
        paddingHorizontal: 14,
        backgroundColor: on ? c.brand : c.inkSoft,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Txt style={{ fontSize: 15, fontWeight: "600", color: on ? "#fff" : c.ink }}>{label}</Txt>
    </Pressable>
  );
}

/** Pastiglie su più righe (priorità, etichette nei fogli). */
export function ChipWrap({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
}

/** Pastiglie in una riga che scorre (filtri). */
export function ChipRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[{ marginHorizontal: -16 }, style]} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
      {children}
    </ScrollView>
  );
}

/** Riquadro con un numero (Stat della webapp). */
export function Stat({ label, value, detail }: { label: string; value: number; detail?: string }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, borderRadius: 16, backgroundColor: c.card, paddingHorizontal: 14, paddingVertical: 12 }}>
      <Txt numberOfLines={1} style={{ fontSize: 14, color: c.muted }}>
        {label}
      </Txt>
      <Txt style={{ fontSize: 26, lineHeight: 32, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{value}</Txt>
      {detail ? (
        <Txt numberOfLines={1} style={{ fontSize: 13, color: c.muted }}>
          {detail}
        </Txt>
      ) : null}
    </View>
  );
}

/** Coppia «etichetta · valore» su una riga (i fatti della scheda di una persona, la salute). */
export function Fact({ label, icon, children }: { label: string; icon?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
      {icon ? <Txt style={{ width: 32, textAlign: "center", fontSize: 22, lineHeight: 28 }}>{icon}</Txt> : null}
      <Txt style={{ flex: 1, color: icon ? c.ink : c.muted, fontWeight: icon ? "600" : "400" }}>{label}</Txt>
      {!isValidElement(children) ? <Txt style={{ fontWeight: "600", fontVariant: ["tabular-nums"], textAlign: "right" }}>{children}</Txt> : children}
    </View>
  );
}

/** Nota piccola e grigia sotto una sezione. */
export function Note({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[{ marginTop: 8, paddingHorizontal: 4 }, style]}>
      <Txt style={{ fontSize: 14, color: c.muted }}>{children}</Txt>
    </View>
  );
}

/**
 * Foglio che sale dal basso (pageSheet di iOS): titolo, «Chiudi» e il contenuto che scorre.
 * Si chiude anche trascinandolo giù.
 */
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const c = useColors();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.canvas }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 10 }}>
          <Txt accessibilityRole="header" numberOfLines={1} style={{ flex: 1, fontSize: 20, lineHeight: 26, fontWeight: "700" }}>
            {title}
          </Txt>
          <Pressable onPress={onClose} accessibilityRole="button" hitSlop={8} style={({ pressed }) => ({ minHeight: 40, justifyContent: "center", borderRadius: 999, paddingHorizontal: 14, backgroundColor: c.inkSoft, opacity: pressed ? 0.6 : 1 })}>
            <Txt style={{ fontWeight: "600" }}>Chiudi</Txt>
          </Pressable>
        </View>
        {/* nel foglio di iOS KeyboardAvoidingView sbaglia i conti: lo spazio per la tastiera lo fa la ScrollView */}
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 }}>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** Titolo piccolo dentro un foglio o una scheda. */
export function Label({ children }: { children: ReactNode }) {
  return <Txt style={{ marginBottom: 8, fontWeight: "600" }}>{children}</Txt>;
}

const dateTime = (ms: number) =>
  new Date(ms).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
export const formatDateTime = dateTime;
