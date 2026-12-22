import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { font, useColors } from "@/theme/colors";
import { ChevronRightIcon } from "./icons";
import { TOP_BAR_HEIGHT, TopBar, Txt } from "./ui";

/**
 * Le righe delle impostazioni (RowLink, RowButton e Toggle della webapp), da mettere in `RowList`
 * (friend-row.tsx): icona emoji, titolo, spiegazione, valore a destra e freccia.
 */
export function Row({
  icon,
  title,
  detail,
  value,
  onPress,
  chevron = true,
  danger = false,
  disabled = false,
}: {
  icon?: string;
  title: string;
  detail?: string;
  value?: string;
  onPress: () => void;
  chevron?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}, ${value}` : title}
      style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pressed ? c.fill : undefined, opacity: disabled ? 0.5 : 1 })}
    >
      {icon ? <Txt style={{ width: 32, textAlign: "center", fontSize: 22, lineHeight: 28 }}>{icon}</Txt> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt style={{ fontWeight: "600", color: danger ? c.badInk : c.ink }}>{title}</Txt>
        {detail ? <Txt style={{ fontSize: 14, color: c.muted }}>{detail}</Txt> : null}
      </View>
      {value !== undefined ? <Txt style={{ color: c.muted, fontVariant: ["tabular-nums"] }}>{value}</Txt> : null}
      {chevron && !danger ? <ChevronRightIcon size={20} color={c.muted} /> : null}
    </Pressable>
  );
}

/** Interruttore (Toggle della webapp): quello di sistema col viola del marchio. */
export function Toggle({ label, hint, checked, onChange, disabled = false }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const c = useColors();
  return (
    <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, opacity: disabled ? 0.6 : 1 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt style={{ fontWeight: "600" }}>{label}</Txt>
        {hint ? <Txt style={{ marginTop: 2, fontSize: 14, color: c.muted }}>{hint}</Txt> : null}
      </View>
      <Switch value={checked} onValueChange={onChange} disabled={disabled} trackColor={{ true: c.brand }} accessibilityLabel={label} />
    </View>
  );
}

/** Selettore a segmenti (Segmented della webapp). */
export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  label,
  style,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: ReactNode; a11y?: string }>;
  label: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[{ flexDirection: "row", borderRadius: 999, backgroundColor: c.inkSoft, padding: 4 }, style]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityLabel={o.a11y ?? (typeof o.label === "string" ? o.label : undefined)}
            accessibilityState={{ checked: on }}
            style={{
              flex: 1,
              minHeight: 40,
              borderRadius: 999,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 8,
              backgroundColor: on ? (c.scheme === "dark" ? "#403c4b" : "#ffffff") : "transparent",
              boxShadow: on ? "0 1px 2px rgba(0, 0, 0, 0.1), 0 4px 12px -4px rgba(0, 0, 0, 0.16)" : undefined,
            }}
          >
            {typeof o.label === "string" ? (
              <Txt numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[font, { fontWeight: "600", color: on ? c.ink : c.muted }]}>
                {o.label}
              </Txt>
            ) : (
              o.label
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Pagina con un modulo (dalla 0.31.0): scorre, lascia spazio alla tastiera e ha la barra con la freccia. */
export function FormScreen({ title, children }: { title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = useState(false);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 2)}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR_HEIGHT + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
      >
        {children}
      </ScrollView>
      <TopBar title={title} back bell={false} smallTitle scrolled={scrolled} />
    </KeyboardAvoidingView>
  );
}
