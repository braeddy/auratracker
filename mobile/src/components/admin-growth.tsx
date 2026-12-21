import type { AdminAction, AdminActiveDay, AdminFunnel, AdminRetentionWeek } from "@shared/types";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useAdminActions, useAdminGrowth } from "@common/admin";
import { timeAgo } from "@/lib/time";
import { useColors } from "@/theme/colors";
import { Loading, Note, Sheet, Stat, formatDateTime } from "./admin-ui";
import { RowList } from "./friend-row";
import { Row, Segmented } from "./settings-ui";
import { Button, ErrorBox, Section, Txt } from "./ui";

/**
 * Gli strumenti di controllo della 2.33.0 nello «Stato» dell'app (dalla 0.30.0): chi apre l'app, ritorno dopo
 * l'iscrizione, percorso del nuovo iscritto e diario del team. In vista una riga per ognuno, il resto in un foglio.
 */

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

type GrowthSheet = "attivi" | "ritorno" | "percorso" | "diario";

export function GrowthSection() {
  const q = useAdminGrowth();
  const actions = useAdminActions();
  const [sheet, setSheet] = useState<GrowthSheet | null>(null);
  const g = q.data;
  const lastWeek = g?.retention.filter((w) => w.users > 0 && w.d7 !== null).slice(-1)[0];
  const close = () => setSheet(null);

  return (
    <Section title="Crescita">
      {q.isError ? (
        <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />
      ) : (
        <RowList>
          <Row icon="👀" title="Chi apre l'app" detail={g ? `${g.week} in 7 giorni · ${g.month} in 30` : "…"} value={g ? `${g.today} oggi` : undefined} onPress={() => setSheet("attivi")} disabled={!g} />
          <Row
            icon="🔁"
            title="Ritorno dopo l'iscrizione"
            detail={lastWeek ? `Sett. ${lastWeek.label}: ${pct(lastWeek.d7!, lastWeek.users)}% dopo 7 giorni` : "Per settimana d'iscrizione"}
            onPress={() => setSheet("ritorno")}
            disabled={!g}
          />
          <Row
            icon="🧭"
            title="Percorso del nuovo iscritto"
            detail={g ? `${pct(g.funnel.recent.friend, g.funnel.recent.users)}% con un amico nei primi 30 giorni` : "…"}
            onPress={() => setSheet("percorso")}
            disabled={!g}
          />
          <Row
            icon="📒"
            title="Diario del team"
            detail={actions.data?.length ? `L'ultima ${timeAgo(actions.data[0]!.at)}: ${actions.data[0]!.adminName}` : "Verifiche, admin, sospensioni, eliminazioni"}
            value={actions.data ? String(actions.data.length) : undefined}
            onPress={() => setSheet("diario")}
          />
        </RowList>
      )}

      <Sheet visible={sheet === "attivi"} title="Chi apre l'app" onClose={close}>
        {g ? (
          <>
            <View style={{ marginBottom: 12, flexDirection: "row", gap: 8 }}>
              <Stat label="Oggi" value={g.today} />
              <Stat label="7 giorni" value={g.week} />
              <Stat label="30 giorni" value={g.month} />
            </View>
            <ActiveDaysChart days={g.days} />
            <Note>Conta chi ha aperto l'app o il sito, anche senza scrivere o dare aura.</Note>
          </>
        ) : null}
      </Sheet>

      <Sheet visible={sheet === "ritorno"} title="Ritorno dopo l'iscrizione" onClose={close}>
        {g ? <Retention weeks={g.retention} /> : null}
      </Sheet>

      <Sheet visible={sheet === "percorso"} title="Percorso del nuovo iscritto" onClose={close}>
        {g ? <Funnel recent={g.funnel.recent} all={g.funnel.all} /> : null}
      </Sheet>

      <Sheet visible={sheet === "diario"} title="Diario del team" onClose={close}>
        <ActionsLog />
      </Sheet>
    </Section>
  );
}

const DAY_SERIES = [
  { value: "active", label: "Persone" },
  { value: "signups", label: "Iscritti" },
] as const;
type DaySeries = (typeof DAY_SERIES)[number]["value"];

/** 30 barre, una serie alla volta, col giorno toccato in evidenza (come ActiveDaysChart della webapp). */
function ActiveDaysChart({ days }: { days: AdminActiveDay[] }) {
  const c = useColors();
  const [metric, setMetric] = useState<DaySeries>("active");
  const [picked, setPicked] = useState<number | null>(null);
  if (!days.length) return null;
  const max = Math.max(1, ...days.map((d) => d[metric]));
  const shown = picked ?? days.length - 1;
  const day = days[shown]!;
  return (
    <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
      <Segmented<DaySeries> label="Cosa mostrare nel grafico" value={metric} onChange={setMetric} options={DAY_SERIES.map((m) => ({ value: m.value, label: m.label }))} />
      <Txt style={{ marginTop: 14, color: c.muted }}>
        {day.label}: <Txt style={{ fontWeight: "700", color: c.ink }}>{day[metric]}</Txt>
      </Txt>
      <View style={{ marginTop: 12, height: 130, flexDirection: "row", alignItems: "flex-end" }}>
        {days.map((d, i) => (
          <Pressable key={d.day} onPress={() => setPicked(i)} accessibilityRole="button" accessibilityLabel={`${d.label}: ${d[metric]}`} style={{ flex: 1, height: "100%", justifyContent: "flex-end", paddingHorizontal: 1 }}>
            <View
              style={{
                height: `${Math.max(d[metric] ? 4 : 1, (d[metric] / max) * 100)}%`,
                borderTopLeftRadius: 3,
                borderTopRightRadius: 3,
                backgroundColor: c.brand,
                opacity: i === shown ? 1 : 0.4,
              }}
            />
          </Pressable>
        ))}
      </View>
      <View style={{ marginTop: 6, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: c.line, paddingTop: 6 }}>
        <Txt style={{ fontSize: 13, color: c.muted }}>{days[0]!.label.split(" ")[1]}</Txt>
        <Txt style={{ fontSize: 13, color: c.muted }}>{days[Math.floor(days.length / 2)]!.label.split(" ")[1]}</Txt>
        <Txt style={{ fontSize: 13, color: c.muted }}>oggi</Txt>
      </View>
    </View>
  );
}

/** Una riga per settimana d'iscrizione, la più recente in cima; tre colonne: 1, 7 e 30 giorni dopo. */
function Retention({ weeks }: { weeks: AdminRetentionWeek[] }) {
  const c = useColors();
  const rows = weeks.filter((w) => w.users > 0).reverse();
  const col = { width: 64, textAlign: "right" as const };
  const cell = (n: number | null, of: number, label: string) => (
    <View key={label} accessible accessibilityLabel={n === null ? `${label}: presto per dirlo` : `${label}: ${pct(n, of)}%, ${n} su ${of}`} style={{ width: 64, alignItems: "flex-end" }}>
      {n === null ? (
        <Txt style={{ color: c.muted }}>—</Txt>
      ) : (
        <>
          <Txt style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>{pct(n, of)}%</Txt>
          <Txt style={{ fontSize: 13, color: c.muted, fontVariant: ["tabular-nums"] }}>
            {n} su {of}
          </Txt>
        </>
      )}
    </View>
  );
  if (!rows.length) {
    return (
      <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
        <Txt style={{ color: c.muted }}>Nessun iscritto nelle ultime 8 settimane.</Txt>
      </View>
    );
  }
  return (
    <>
      <RowList>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Txt style={{ flex: 1, fontSize: 14, fontWeight: "600", color: c.muted }}>Iscritti</Txt>
          <Txt style={[col, { fontSize: 14, fontWeight: "600", color: c.muted }]}>1 giorno</Txt>
          <Txt style={[col, { fontSize: 14, fontWeight: "600", color: c.muted }]}>7 giorni</Txt>
          <Txt style={[col, { fontSize: 14, fontWeight: "600", color: c.muted }]}>30 giorni</Txt>
        </View>
        {rows.map((w) => (
          <View key={w.week} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10 }}>
            <View style={{ flex: 1 }} accessible accessibilityLabel={`${w.users} iscritti nella settimana del ${w.label}`}>
              <Txt style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>{w.users}</Txt>
              <Txt style={{ fontSize: 13, color: c.muted }}>sett. {w.label}</Txt>
            </View>
            {cell(w.d1, w.users, "Dopo 1 giorno")}
            {cell(w.d7, w.users, "Dopo 7 giorni")}
            {cell(w.d30, w.users, "Dopo 30 giorni")}
          </View>
        ))}
      </RowList>
      <Note>Per ogni settimana d'iscrizione, quanti hanno riaperto l'app almeno 1, 7 o 30 giorni dopo essersi iscritti. «—»: è ancora presto per dirlo.</Note>
    </>
  );
}

const FUNNEL_STEPS: Array<{ key: Exclude<keyof AdminFunnel, "users">; label: string }> = [
  { key: "friend", label: "Ha almeno un amico" },
  { key: "gaveAura", label: "Ha dato aura" },
  { key: "posted", label: "Ha scritto un post" },
  { key: "notifications", label: "Ha attivato le notifiche" },
];

function Funnel({ recent, all }: { recent: AdminFunnel; all: AdminFunnel }) {
  const c = useColors();
  const [period, setPeriod] = useState<"recenti" | "tutti">("recenti");
  const f = period === "recenti" ? recent : all;
  return (
    <>
      <Segmented
        label="Quali iscritti"
        value={period}
        onChange={setPeriod}
        options={[
          { value: "recenti", label: "Ultimi 30 giorni" },
          { value: "tutti", label: "Da sempre" },
        ]}
        style={{ marginBottom: 12 }}
      />
      <View style={{ gap: 14, borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
        <Txt>
          <Txt style={{ fontWeight: "800", fontVariant: ["tabular-nums"] }}>{f.users}</Txt> iscritti
        </Txt>
        {FUNNEL_STEPS.map((step) => (
          <View key={step.key} accessible accessibilityLabel={`${step.label}: ${pct(f[step.key], f.users)}%, ${f[step.key]}`}>
            <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
              <Txt style={{ flex: 1 }}>{step.label}</Txt>
              <Txt style={{ fontVariant: ["tabular-nums"] }}>
                <Txt style={{ fontWeight: "700" }}>{pct(f[step.key], f.users)}%</Txt>
                <Txt style={{ fontSize: 14, color: c.muted }}> · {f[step.key]}</Txt>
              </Txt>
            </View>
            <View style={{ marginTop: 6, height: 8, overflow: "hidden", borderRadius: 999, backgroundColor: c.fill }}>
              <View style={{ height: "100%", width: `${pct(f[step.key], f.users)}%`, borderRadius: 999, backgroundColor: c.brand }} />
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

const ACTION_LABELS: Record<string, { icon: string; text: string }> = {
  verify: { icon: "✔️", text: "ha verificato" },
  unverify: { icon: "➖", text: "ha tolto il badge a" },
  admin_add: { icon: "🛡️", text: "ha reso admin" },
  admin_remove: { icon: "🚪", text: "ha tolto l'accesso admin a" },
  suspend: { icon: "⏸️", text: "ha sospeso" },
  unsuspend: { icon: "▶️", text: "ha riattivato" },
  delete_account: { icon: "🗑️", text: "ha eliminato l'account di" },
  report_remove: { icon: "🚩", text: "ha tolto il contenuto segnalato di" },
  report_dismiss: { icon: "🕊️", text: "ha ignorato una segnalazione su" },
  report_delete_account: { icon: "🗑️", text: "ha eliminato, da una segnalazione, l'account di" },
};

/** Una voce del diario (anche nella scheda della persona). */
export function ActionRow({ a }: { a: AdminAction }) {
  const c = useColors();
  const l = ACTION_LABELS[a.action] ?? { icon: "•", text: a.action };
  return (
    <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
      <Txt style={{ width: 24, textAlign: "center" }}>{l.icon}</Txt>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt>
          <Txt style={{ fontWeight: "700" }}>{a.adminName}</Txt> {l.text} <Txt style={{ fontWeight: "700" }}>{a.targetName ?? "qualcuno"}</Txt>
        </Txt>
        {a.detail ? <Txt style={{ fontSize: 14, color: c.muted }}>{a.detail}</Txt> : null}
        <Txt style={{ fontSize: 14, color: c.muted }}>
          {timeAgo(a.at)} · {formatDateTime(a.at)}
        </Txt>
      </View>
    </View>
  );
}

function ActionsLog() {
  const c = useColors();
  const q = useAdminActions();
  const [all, setAll] = useState(false);
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />;
  if (!q.data.length) {
    return (
      <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
        <Txt style={{ color: c.muted }}>Ancora nessuna azione registrata: da qui in poi compaiono verifiche, admin, sospensioni, eliminazioni e segnalazioni decise.</Txt>
      </View>
    );
  }
  const shown = all ? q.data : q.data.slice(0, 20);
  return (
    <>
      <RowList>
        {shown.map((a) => (
          <ActionRow key={a.id} a={a} />
        ))}
      </RowList>
      {q.data.length > shown.length ? <Button title={`Mostra tutte (${q.data.length})`} variant="secondary" onPress={() => setAll(true)} style={{ marginTop: 12 }} /> : null}
    </>
  );
}
