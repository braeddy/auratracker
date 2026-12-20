import { REPORT_REASONS, REPORT_REASONS_BY_KIND, type ReportKind, type ReportReason } from "@shared/schemas";
import { useState, type ReactNode } from "react";
import { Pressable, TextInput, View } from "react-native";
import { openTerms } from "@/lib/privacy";
import { useReport } from "@common/reports";
import { font, useColors } from "@/theme/colors";
import { Sheet } from "./admin-ui";
import { showToast } from "./toast";
import { Button, ErrorBox, Txt } from "./ui";

const WHAT: Record<ReportKind, string> = { post: "il post", comment: "il commento", user: "la persona", vote: "l'aura" };

/**
 * Foglio «Segnala» (ReportSheet della webapp, dalla 0.11.0): motivo, nota facoltativa e invio.
 * Il team la controlla entro 24 ore dalla dashboard admin, come promettono i Termini d'uso.
 * Dalla 0.14.0 anche l'aura data da qualcuno (`kind="vote"`, `id` = chi l'ha data, `postId` = il post), con i suoi motivi.
 */
export function ReportSheet({ target, onClose }: { target: { kind: ReportKind; id: string; postId?: string; name?: string } | null; onClose: () => void }) {
  const c = useColors();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const report = useReport();

  function close() {
    setReason(null);
    setNote("");
    report.reset();
    onClose();
  }

  function send() {
    if (!target || !reason) return;
    report.mutate(
      { kind: target.kind, targetId: target.id, ...(target.postId ? { postId: target.postId } : {}), reason, note: note.trim() },
      {
        onSuccess: (r) => {
          close();
          showToast({ message: r.created ? "Grazie: la controlliamo entro 24 ore." : "L'avevi già segnalato: la stiamo controllando." });
        },
      },
    );
  }

  const title = !target ? "" : target.kind === "user" && target.name ? `Segnala ${target.name}` : `Segnala ${WHAT[target.kind]}${target.name ? ` di ${target.name}` : ""}`;

  return (
    <Sheet visible={target !== null} title={title} onClose={close}>
      <Txt style={{ color: c.muted, marginBottom: 16, lineHeight: 22 }}>
        {target?.kind === "vote"
          ? "Chi è segnalato non saprà che sei tu. Il team controlla entro 24 ore e, se l'aura non è giusta, la toglie."
          : "Chi è segnalato non saprà che sei tu. Il team controlla entro 24 ore e toglie quello che va contro i Termini d'uso."}
      </Txt>
      <Txt style={{ fontWeight: "600", marginBottom: 8 }}>Perché?</Txt>
      <View accessibilityRole="radiogroup" style={{ borderRadius: 16, backgroundColor: c.card, overflow: "hidden" }}>
        {REPORT_REASONS_BY_KIND[target?.kind ?? "post"].map((key, i) => {
          const label = REPORT_REASONS[key];
          const on = reason === key;
          return (
            <Pressable
              key={key}
              onPress={() => setReason(key)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => ({
                minHeight: 48,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 16,
                borderTopWidth: i > 0 ? 1 : 0,
                borderTopColor: c.line,
                backgroundColor: pressed ? c.fill : "transparent",
              })}
            >
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? c.brand : c.muted, alignItems: "center", justifyContent: "center" }}>
                {on ? <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: c.brand }} /> : null}
              </View>
              <Txt style={{ flex: 1 }}>{label}</Txt>
            </Pressable>
          );
        })}
      </View>

      <Txt style={{ fontWeight: "600", marginTop: 16, marginBottom: 6 }}>Vuoi aggiungere qualcosa? (facoltativo)</Txt>
      <TextInput
        value={note}
        onChangeText={setNote}
        maxLength={500}
        multiline
        placeholder="Racconta cosa non va"
        placeholderTextColor={c.muted}
        selectionColor={c.brand}
        accessibilityLabel="Nota per il team, facoltativa"
        autoComplete="off"
        style={[font, { minHeight: 80, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.field, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontSize: 16, color: c.ink, textAlignVertical: "top" }]}
      />

      {report.error ? (
        <View style={{ marginTop: 12 }}>
          <ErrorBox message={report.error.message} />
        </View>
      ) : null}
      <Button title="Invia segnalazione" onPress={send} disabled={!reason} loading={report.isPending} style={{ marginTop: 16 }} />
      <Txt onPress={openTerms} accessibilityRole="link" style={{ marginTop: 14, textAlign: "center", fontSize: 14, fontWeight: "600", color: c.brandInk }}>
        Termini d'uso
      </Txt>
    </Sheet>
  );
}

/** Pulsante discreto con icona e parola («Segnala il post», «Blocca»): grigio, a pillola, come nella webapp. */
export function QuietButton({ label, icon, onPress, disabled }: { label: string; icon: (color: string) => ReactNode; onPress: () => void; disabled?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 16,
        borderRadius: 999,
        backgroundColor: pressed ? c.fill : "transparent",
        opacity: disabled ? 0.5 : 1,
      })}
    >
      {icon(c.muted as string)}
      <Txt style={{ fontWeight: "600", color: c.muted }}>{label}</Txt>
    </Pressable>
  );
}
