import { TASK_TITLE_MAX } from "@shared/schemas";
import type { AdminLabel, AdminTask, AdminTaskStatus } from "@shared/types";
import { useState } from "react";
import { Alert, Pressable, TextInput, View } from "react-native";
import { useCurrentUser } from "@/lib/auth";
import { useAdminBoard, useCreateLabel, useCreateTask, useDeleteLabel, useDeleteTask, useUpdateTask } from "@common/admin";
import { timeAgo } from "@/lib/time";
import { font, useColors } from "@/theme/colors";
import { Chip, ChipRow, ChipWrap, Label, Loading, Note, Sheet, formatDateTime } from "./admin-ui";
import { RowList } from "./friend-row";
import { Row, Segmented } from "./settings-ui";
import { showToast } from "./toast";
import { Button, ErrorBox, Field, Section, Txt } from "./ui";

/**
 * «Bacheca» della dashboard admin: la stessa `kanban_tasks` del bot Telegram. Nella webapp le tre colonne, il modulo
 * della nuova attività, le etichette e il team stanno tutti aperti uno sotto l'altro; qui si vede una colonna alla
 * volta (Da fare / In corso / Fatte), ogni attività è una riga e si apre in un foglio, e il resto sta dietro un tocco.
 */

const PRIORITIES = [
  { icon: "🔴", label: "Urgente" },
  { icon: "🟠", label: "Alta" },
  { icon: "⚪", label: "Normale" },
  { icon: "🔵", label: "Bassa" },
] as const;

const COLUMNS: Array<{ status: AdminTaskStatus; label: string; empty: string }> = [
  { status: "todo", label: "Da fare", empty: "Niente da fare. 🎉" },
  { status: "doing", label: "In corso", empty: "Nessuno ci sta lavorando." },
  { status: "done", label: "Fatte", empty: "Niente finito negli ultimi 7 giorni." },
];

type SheetState = { kind: "task"; id: number } | { kind: "new" } | { kind: "labels" } | { kind: "team" } | null;

export function BoardTab() {
  const c = useColors();
  const q = useAdminBoard();
  const [status, setStatus] = useState<AdminTaskStatus>("todo");
  const [filter, setFilter] = useState<number | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />;
  const { tasks, labels, team } = q.data;
  const filtered = tasks.filter((t) => filter === null || t.labels.some((l) => l.id === filter));
  const count = (s: AdminTaskStatus) => filtered.filter((t) => t.status === s).length;
  const list = filtered.filter((t) => t.status === status);
  const col = COLUMNS.find((x) => x.status === status)!;
  const openTask = sheet?.kind === "task" ? tasks.find((t) => t.id === sheet.id) : undefined;

  return (
    <>
      <Button title="Nuova attività" onPress={() => setSheet({ kind: "new" })} icon={<Txt style={{ color: "#fff", fontSize: 20, lineHeight: 22, fontWeight: "700" }}>+</Txt>} style={{ marginBottom: 16 }} />

      <Segmented<AdminTaskStatus>
        label="Quali attività mostrare"
        value={status}
        onChange={setStatus}
        options={COLUMNS.map((x) => ({ value: x.status, label: `${x.label} ${count(x.status)}`, a11y: `${x.label}: ${count(x.status)}` }))}
        style={{ marginBottom: 12 }}
      />

      {labels.length > 0 ? (
        <ChipRow style={{ marginBottom: 12 }}>
          <Chip label="Tutte" on={filter === null} onPress={() => setFilter(null)} />
          {labels.map((l) => (
            <Chip key={l.id} label={`${l.emoji} ${l.name}`} on={filter === l.id} onPress={() => setFilter(filter === l.id ? null : l.id)} />
          ))}
        </ChipRow>
      ) : null}

      <Section>
        {list.length ? (
          <RowList>
            {list.map((t) => (
              <TaskRow key={t.id} task={t} onPress={() => setSheet({ kind: "task", id: t.id })} />
            ))}
          </RowList>
        ) : (
          <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
            <Txt style={{ color: c.muted }}>{col.empty}</Txt>
          </View>
        )}
      </Section>

      <Section title="Gestisci">
        <RowList>
          <Row icon="🏷️" title="Etichette" detail="Crea o elimina" value={String(labels.length)} onPress={() => setSheet({ kind: "labels" })} />
          <Row icon="👥" title="Team" detail="Chi è admin e il suo Telegram" value={String(team.length)} onPress={() => setSheet({ kind: "team" })} />
        </RowList>
        <Note>È la stessa bacheca del bot Telegram: le modifiche si vedono anche lì.</Note>
      </Section>

      <Sheet visible={sheet?.kind === "new"} title="Nuova attività" onClose={() => setSheet(null)}>
        <NewTask labels={labels} onDone={() => setSheet(null)} />
      </Sheet>
      <Sheet visible={sheet?.kind === "task" && openTask !== undefined} title={openTask ? `Attività #${openTask.id}` : ""} onClose={() => setSheet(null)}>
        {openTask ? <TaskDetail task={openTask} labels={labels} onDeleted={() => setSheet(null)} /> : null}
      </Sheet>
      <Sheet visible={sheet?.kind === "labels"} title="Etichette" onClose={() => setSheet(null)}>
        <Labels labels={labels} />
      </Sheet>
      <Sheet visible={sheet?.kind === "team"} title="Team" onClose={() => setSheet(null)}>
        <RowList>
          {team.map((m) => (
            <View key={m.username} style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt numberOfLines={1} style={{ fontWeight: "600" }}>
                  {m.displayName ?? `@${m.username}`}
                </Txt>
                <Txt numberOfLines={1} style={{ fontSize: 14, color: c.muted }}>
                  {m.displayName ? `@${m.username}` : "Non ancora iscritto all'app"}
                </Txt>
              </View>
              <Txt style={{ fontSize: 14, color: m.telegram ? c.ink : c.muted }}>{m.telegram ? `✈️ @${m.telegram}` : "Telegram non collegato"}</Txt>
            </View>
          ))}
        </RowList>
        <Note>Dal gruppo Telegram, chi ha l'account collegato compare col nome dell'app: è la stessa persona in tutti e due.</Note>
      </Sheet>
    </>
  );
}

/** Una riga della bacheca: priorità (se non è normale), titolo, chi ci lavora ed etichette. */
function TaskRow({ task: t, onPress }: { task: AdminTask; onPress: () => void }) {
  const c = useColors();
  const who = t.assigneeName ? (t.status === "done" ? `Fatta da ${t.assigneeName}` : `Ci lavora ${t.assigneeName}`) : `Aggiunta da ${t.createdByName}`;
  const pr = PRIORITIES[t.priority] ?? PRIORITIES[2];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t.priority !== 2 ? `${pr.label}. ` : ""}${t.title}. ${who}`}
      style={({ pressed }) => ({ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pressed ? c.fill : undefined })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt numberOfLines={2} style={{ fontWeight: "600" }}>
          {t.priority !== 2 ? `${pr.icon} ` : ""}
          {t.title}
        </Txt>
        <Txt numberOfLines={1} style={{ marginTop: 2, fontSize: 14, color: c.muted }}>
          {who} · {timeAgo(t.updatedAt)}
          {t.labels.length ? ` · ${t.labels.map((l) => l.emoji).join(" ")}` : ""}
        </Txt>
      </View>
      <Txt style={{ fontSize: 13, color: c.muted, fontVariant: ["tabular-nums"] }}>#{t.id}</Txt>
    </Pressable>
  );
}

function PriorityPicker({ value, onChange }: { value: number; onChange: (p: number) => void }) {
  return (
    <ChipWrap>
      {PRIORITIES.map((p, i) => (
        <Chip key={p.label} label={`${p.icon} ${p.label}`} on={value === i} onPress={() => onChange(i)} />
      ))}
    </ChipWrap>
  );
}

function LabelPicker({ labels, value, onChange }: { labels: AdminLabel[]; value: number[]; onChange: (ids: number[]) => void }) {
  return (
    <ChipWrap>
      {labels.map((l) => {
        const on = value.includes(l.id);
        return <Chip key={l.id} label={`${l.emoji} ${l.name}`} on={on} onPress={() => onChange(on ? value.filter((id) => id !== l.id) : [...value, l.id])} />;
      })}
    </ChipWrap>
  );
}

function NewTask({ labels, onDone }: { labels: AdminLabel[]; onDone: () => void }) {
  const c = useColors();
  const create = useCreateTask();
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState(2);
  const [picked, setPicked] = useState<number[]>([]);
  const [error, setError] = useState<string>();

  const submit = () => {
    const clean = title.replace(/\s+/g, " ").trim();
    if (!clean) return setError("Scrivi cosa c'è da fare.");
    setError(undefined);
    create.mutate(
      { title: clean, priority, labelIds: picked },
      {
        onSuccess: () => {
          showToast({ message: "Attività aggiunta" });
          onDone();
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <View style={{ gap: 20 }}>
      <View>
        <Label>Cosa c'è da fare</Label>
        <TextInput
          value={title}
          onChangeText={setTitle}
          maxLength={TASK_TITLE_MAX}
          multiline
          autoFocus
          placeholder="Es. Sistemare il login su Android"
          placeholderTextColor={c.muted}
          selectionColor={c.brand}
          autoComplete="off"
          textContentType="none"
          accessibilityLabel="Cosa c'è da fare"
          style={[font, { minHeight: 88, borderRadius: 16, borderWidth: 1, borderColor: error ? c.bad : c.line, backgroundColor: c.field, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontSize: 16, color: c.ink, textAlignVertical: "top" }]}
        />
        {error ? <Txt style={{ marginTop: 6, fontSize: 14, fontWeight: "600", color: c.badInk }}>{error}</Txt> : null}
      </View>
      <View>
        <Label>Priorità</Label>
        <PriorityPicker value={priority} onChange={setPriority} />
      </View>
      {labels.length ? (
        <View>
          <Label>Etichette</Label>
          <LabelPicker labels={labels} value={picked} onChange={setPicked} />
        </View>
      ) : null}
      <Button title="Aggiungi" onPress={submit} loading={create.isPending} />
    </View>
  );
}

function TaskDetail({ task: t, labels, onDeleted }: { task: AdminTask; labels: AdminLabel[]; onDeleted: () => void }) {
  const c = useColors();
  const me = useCurrentUser();
  const update = useUpdateTask();
  const remove = useDeleteTask();
  const change = (v: Omit<Parameters<typeof update.mutate>[0], "id">, done?: string) =>
    update.mutate({ id: t.id, ...v }, { onSuccess: () => done && showToast({ message: done }), onError: (err) => showToast({ message: err.message }) });
  const mine = t.assigneeUsername !== null && t.assigneeUsername.toLowerCase() === me.username.toLowerCase();

  const del = () =>
    Alert.alert("Eliminare l'attività?", t.title, [
      { text: "Annulla", style: "cancel" },
      {
        text: "Elimina",
        style: "destructive",
        onPress: () =>
          remove.mutate(t.id, {
            onSuccess: () => {
              showToast({ message: "Attività eliminata" });
              onDeleted();
            },
            onError: (err) => showToast({ message: err.message }),
          }),
      },
    ]);

  return (
    <View style={{ gap: 20 }}>
      <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
        <Txt style={{ fontSize: 18, lineHeight: 24, fontWeight: "700" }}>{t.title}</Txt>
        <Txt style={{ marginTop: 6, fontSize: 14, color: c.muted }}>
          {t.status === "todo" ? "📋 Da fare" : t.status === "doing" ? `🔨 Ci lavora ${t.assigneeName ?? "qualcuno"}` : `✅ Fatta${t.assigneeName ? ` da ${t.assigneeName}` : ""}`}
        </Txt>
      </View>

      {/* le azioni giuste per lo stato, come i pulsanti del bot */}
      <View style={{ gap: 8 }}>
        {t.status === "todo" ? (
          <>
            <Button title="🙋 Prendo io" onPress={() => change({ status: "doing" }, "Ora ci lavori tu")} />
            <Button title="✅ Fatto" variant="secondary" onPress={() => change({ status: "done" }, "Segnata come fatta")} />
          </>
        ) : null}
        {t.status === "doing" ? (
          <>
            <Button title="✅ Fatto" onPress={() => change({ status: "done" }, "Segnata come fatta")} />
            {!mine ? <Button title="🙋 Prendo io" variant="secondary" onPress={() => change({ status: "doing" }, "Ora ci lavori tu")} /> : null}
            <Button title="↩️ Lascia" variant="secondary" onPress={() => change({ status: "todo" }, "Rimessa tra le cose da fare")} />
          </>
        ) : null}
        {t.status === "done" ? <Button title="↩️ Riapri" variant="secondary" onPress={() => change({ status: "todo" }, "Riaperta")} /> : null}
      </View>

      <View>
        <Label>Priorità</Label>
        <PriorityPicker value={t.priority} onChange={(p) => change({ priority: p })} />
      </View>
      {labels.length ? (
        <View>
          <Label>Etichette</Label>
          <LabelPicker labels={labels} value={t.labels.map((l) => l.id)} onChange={(ids) => change({ labelIds: ids })} />
        </View>
      ) : null}

      <Txt style={{ fontSize: 14, color: c.muted }}>
        Aggiunta da {t.createdByName} il {formatDateTime(t.createdAt)}
        {t.doneAt ? `, finita il ${formatDateTime(t.doneAt)}` : ""}.
      </Txt>
      <Button title="Elimina attività" variant="danger" onPress={del} loading={remove.isPending} />
    </View>
  );
}

function Labels({ labels }: { labels: Array<AdminLabel & { open: number }> }) {
  const c = useColors();
  const create = useCreateLabel();
  const remove = useDeleteLabel();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [error, setError] = useState<string>();

  const submit = () => {
    if (!name.trim()) return setError("Scrivi il nome.");
    setError(undefined);
    create.mutate(
      { name: name.trim(), emoji: emoji.trim() || undefined },
      {
        onSuccess: () => {
          setName("");
          setEmoji("");
          showToast({ message: "Etichetta creata" });
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  const del = (l: AdminLabel & { open: number }) =>
    Alert.alert(`Eliminare ${l.emoji} ${l.name}?`, l.open ? `Si toglie anche dalle ${l.open === 1 ? "attività aperta che la usa" : `${l.open} attività aperte che la usano`}.` : undefined, [
      { text: "Annulla", style: "cancel" },
      { text: "Elimina", style: "destructive", onPress: () => remove.mutate(l.id, { onSuccess: () => showToast({ message: "Etichetta eliminata" }), onError: (err) => showToast({ message: err.message }) }) },
    ]);

  return (
    <>
      <Section>
        <RowList>
          {labels.map((l) => (
            <View key={l.id} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 16, paddingRight: 8, paddingVertical: 8 }}>
              <Txt style={{ width: 28, textAlign: "center", fontSize: 22, lineHeight: 28 }}>{l.emoji}</Txt>
              <View style={{ flex: 1 }}>
                <Txt style={{ fontWeight: "600" }}>{l.name}</Txt>
                <Txt style={{ fontSize: 14, color: c.muted }}>{l.open === 1 ? "1 attività aperta" : `${l.open} attività aperte`}</Txt>
              </View>
              <Pressable onPress={() => del(l)} accessibilityRole="button" accessibilityLabel={`Elimina l'etichetta ${l.name}`} style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", borderRadius: 999, paddingHorizontal: 12, backgroundColor: pressed ? c.badSoft : undefined })}>
                <Txt style={{ fontWeight: "600", color: c.badInk }}>Elimina</Txt>
              </Pressable>
            </View>
          ))}
        </RowList>
      </Section>
      <Section title="Nuova etichetta">
        <View style={{ gap: 12, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ width: 72 }}>
              <Field label="Emoji" value={emoji} onChangeText={setEmoji} placeholder="🏷" maxLength={8} autoComplete="off" textContentType="none" style={[font, { height: 48, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.field, textAlign: "center", fontSize: 20, color: c.ink }]} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Nome" value={name} onChangeText={setName} placeholder="es. android" maxLength={24} autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="none" returnKeyType="done" onSubmitEditing={submit} />
            </View>
          </View>
          <Txt style={{ fontSize: 14, fontWeight: error ? "600" : "400", color: error ? c.badInk : c.muted }}>{error ?? "Una parola sola; l'emoji è facoltativa."}</Txt>
          <Button title="Crea" variant="secondary" onPress={submit} loading={create.isPending} />
        </View>
      </Section>
    </>
  );
}
