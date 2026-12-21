import type { AdminUserInfo, AdminUserReport } from "@shared/types";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useAdminModeration, useDeleteUser, useSuspendUser } from "@common/admin";
import { useCurrentUser } from "@/lib/auth";
import { timeAgo } from "@/lib/time";
import { useColors } from "@/theme/colors";
import { ActionRow } from "./admin-growth";
import { Loading } from "./admin-ui";
import { RowList } from "./friend-row";
import { ChevronRightIcon } from "./icons";
import { showToast } from "./toast";
import { Button, ErrorBox, Field, Section, Txt } from "./ui";

/**
 * Moderazione sulla persona nella scheda della dashboard admin (dalla 0.30.0, come UserModeration della webapp
 * 2.33.0): segnalazioni ricevute e fatte, blocchi, azioni del team, poi Sospendi/Riattiva ed Elimina.
 * Nella webapp il motivo della sospensione si chiede con prompt(); qui c'è un campo nel foglio.
 */

const KIND_LABEL: Record<AdminUserReport["kind"], string> = { post: "Post", comment: "Commento", user: "Persona", vote: "Aura data" };
const REPORT_STATUS: Record<AdminUserReport["status"], string> = { open: "da controllare", removed: "tolta", dismissed: "ignorata" };

// niente suggerimenti della tastiera né compilazione automatica (come noAutofill della webapp)
const noAutofill = { autoCapitalize: "none", autoCorrect: false, autoComplete: "off", textContentType: "none", spellCheck: false } as const;

export function UserModeration({ user, onDeleted }: { user: AdminUserInfo; onDeleted: () => void }) {
  const c = useColors();
  const q = useAdminModeration(user.username);
  const me = useCurrentUser();
  const suspend = useSuspendUser();
  const remove = useDeleteUser();
  const [step, setStep] = useState<"suspend" | "delete" | null>(null);
  const [reason, setReason] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [error, setError] = useState<string | undefined>();

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />;
  const m = q.data;
  const isMe = me.username.toLowerCase() === user.username.toLowerCase();
  const locked = isMe ? "È il tuo account." : user.admin !== null ? "È un admin: togli prima l'accesso alla dashboard." : null;
  const nameOk = confirmName.trim().replace(/^@/, "").toLowerCase() === user.username.toLowerCase();

  const reactivate = () =>
    suspend.mutate(
      { username: user.username, value: false },
      { onSuccess: () => showToast({ message: `${user.displayName} può di nuovo entrare.` }), onError: (e) => showToast({ message: e.message }) },
    );
  const doSuspend = () =>
    suspend.mutate(
      { username: user.username, value: true, reason: reason.trim() || undefined },
      {
        onSuccess: () => {
          setStep(null);
          setReason("");
          showToast({ message: `${user.displayName} è sospeso.` });
        },
        onError: (e) => showToast({ message: e.message }),
      },
    );
  const doDelete = () => {
    setError(undefined);
    remove.mutate(
      { username: user.username, confirm: confirmName },
      {
        onSuccess: () => {
          showToast({ message: `Account di ${user.displayName} eliminato.` });
          onDeleted();
        },
        onError: (e) => setError(e.message),
      },
    );
  };

  return (
    <>
      {m.suspendedAt ? (
        <View style={{ marginBottom: 16, flexDirection: "row", gap: 10, borderRadius: 16, backgroundColor: c.warnSoft, padding: 16 }}>
          <Txt style={{ fontSize: 18 }}>⏸️</Txt>
          <View style={{ flex: 1 }}>
            <Txt style={{ color: c.warnInk }}>
              <Txt style={{ fontWeight: "700", color: c.warnInk }}>Sospeso</Txt> {timeAgo(m.suspendedAt)}
              {m.suspendedBy ? ` da ${m.suspendedBy}` : ""}
            </Txt>
            {m.suspendedReason ? <Txt style={{ marginTop: 2, fontSize: 14, color: c.warnInk }}>Motivo: {m.suspendedReason}</Txt> : null}
          </View>
        </View>
      ) : null}

      <Section title="Moderazione">
        <RowList>
          <ModBlock title="Segnalazioni ricevute" count={m.reportsReceived.length} open={m.reportsReceived.some((r) => r.status === "open")}>
            <ReportLines reports={m.reportsReceived} who="da" />
          </ModBlock>
          <ModBlock title="Segnalazioni fatte" count={m.reportsMade.length}>
            <ReportLines reports={m.reportsMade} who="su" />
          </ModBlock>
          <ModBlock title="Persone che ha bloccato" count={m.blocked.length}>
            <People list={m.blocked} />
          </ModBlock>
          <ModBlock title="Bloccato da" count={m.blockedBy.length}>
            <People list={m.blockedBy} />
          </ModBlock>
          <ModBlock title="Azioni del team" count={m.actions.length} flush>
            {m.actions.map((a) => (
              <ActionRow key={a.id} a={a} />
            ))}
          </ModBlock>
        </RowList>
      </Section>

      <Section title="Account">
        {locked && !m.suspendedAt ? (
          <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
            <Txt style={{ color: c.muted }}>{locked} Non si può sospendere né eliminare.</Txt>
          </View>
        ) : m.suspendedAt ? (
          <Button title="▶️ Riattiva l'account" variant="secondary" loading={suspend.isPending} onPress={reactivate} />
        ) : step === "suspend" ? (
          <View style={{ gap: 12, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
            <Txt>Esce subito da app e sito e non può più entrare finché non lo riattivi. Post e aura restano.</Txt>
            <Field label="Motivo (facoltativo)" hint="Lo vede solo il team." value={reason} onChangeText={setReason} maxLength={200} returnKeyType="done" {...noAutofill} autoCapitalize="sentences" />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button title="Annulla" variant="secondary" onPress={() => setStep(null)} style={{ flex: 1 }} />
              <Button title="Sospendi" variant="dark" loading={suspend.isPending} onPress={doSuspend} style={{ flex: 1 }} />
            </View>
          </View>
        ) : step === "delete" ? (
          <View style={{ gap: 12, borderRadius: 16, backgroundColor: c.badSoft, padding: 16 }}>
            <Txt>
              Si cancellano per sempre i suoi post, i post su di lui, l'aura che ha dato, foto, commenti e amicizie. <Txt style={{ fontWeight: "700" }}>Non si torna indietro.</Txt>
            </Txt>
            <Field label={`Per confermare scrivi ${user.username}`} value={confirmName} onChangeText={setConfirmName} error={error} returnKeyType="done" {...noAutofill} />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button title="Annulla" variant="secondary" onPress={() => setStep(null)} style={{ flex: 1 }} />
              <Button title="Elimina" variant="danger" loading={remove.isPending} disabled={!nameOk} onPress={doDelete} style={{ flex: 1, backgroundColor: c.card }} />
            </View>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <Button title="⏸️ Sospendi l'account" variant="secondary" onPress={() => setStep("suspend")} />
            <Button
              title="🗑️ Elimina l'account"
              variant="danger"
              onPress={() => {
                setConfirmName("");
                setError(undefined);
                setStep("delete");
              }}
            />
          </View>
        )}
      </Section>
    </>
  );
}

/** Riga che si apre e si chiude (details/summary della webapp). */
function ModBlock({ title, count, open: warn = false, flush = false, children }: { title: string; count: number; open?: boolean; flush?: boolean; children: ReactNode }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        onPress={() => setOpen(!open)}
        disabled={!count}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${count}`}
        accessibilityState={{ expanded: open, disabled: !count }}
        style={({ pressed }) => ({ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? c.fill : undefined })}
      >
        <Txt style={{ flex: 1, fontWeight: "600", color: count ? c.ink : c.muted }}>{title}</Txt>
        <Txt style={{ fontVariant: ["tabular-nums"], fontWeight: warn ? "700" : "400", color: warn ? c.warnInk : c.muted }}>{count}</Txt>
        {count ? (
          <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
            <ChevronRightIcon size={18} color={c.muted} />
          </View>
        ) : (
          <View style={{ width: 18 }} />
        )}
      </Pressable>
      {open && count ? <View style={flush ? undefined : { paddingHorizontal: 16, paddingBottom: 14, gap: 12 }}>{children}</View> : null}
    </View>
  );
}

function ReportLines({ reports, who }: { reports: AdminUserReport[]; who: string }) {
  const c = useColors();
  return (
    <>
      {reports.map((r) => (
        <View key={r.id}>
          <Txt>
            <Txt style={{ fontWeight: "700" }}>{KIND_LABEL[r.kind]}</Txt> · {r.reasonLabel}{" "}
            <Txt style={{ fontSize: 14, fontWeight: r.status === "open" ? "700" : "400", color: r.status === "open" ? c.warnInk : c.muted }}>({REPORT_STATUS[r.status]})</Txt>
          </Txt>
          {r.snapshot ? <Txt style={{ fontSize: 14, color: c.muted }}>«{r.snapshot}»</Txt> : null}
          <Txt style={{ fontSize: 14, color: c.muted }}>
            {who} {r.other ? `@${r.other.username}` : "account eliminato"} · {timeAgo(r.createdAt)}
          </Txt>
        </View>
      ))}
    </>
  );
}

function People({ list }: { list: Array<{ username: string; displayName: string; at: number }> }) {
  const c = useColors();
  return (
    <>
      {list.map((b) => (
        <Txt key={b.username}>
          {b.displayName}{" "}
          <Txt style={{ fontSize: 14, color: c.muted }}>
            @{b.username} · {timeAgo(b.at)}
          </Txt>
        </Txt>
      ))}
    </>
  );
}
