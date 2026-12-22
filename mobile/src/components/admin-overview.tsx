import type { AdminWeekDay } from "@shared/types";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useAdminOverview } from "@common/admin";
import { timeAgo } from "@/lib/time";
import { hero, useColors } from "@/theme/colors";
import { GrowthSection } from "./admin-growth";
import { Fact, Loading, Note, Sheet, Stat, formatDateTime } from "./admin-ui";
import { RowList } from "./friend-row";
import { Segmented, Row } from "./settings-ui";
import { ErrorBox, Section, Txt, heroSurface } from "./ui";

/**
 * «Stato» della dashboard admin: in vista solo iscritti, attivi, un riassunto della salute, i numeri di oggi e il
 * grafico della settimana. I sette controlli della salute e gli errori si aprono in un foglio.
 */
export function OverviewTab({ onReports }: { onReports: () => void }) {
  const c = useColors();
  const q = useAdminOverview();
  const [sheet, setSheet] = useState<"salute" | "errori" | null>(null);
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />;
  const { stats: s, week, health: h, errors, version, appVersions } = q.data;
  const now = Date.now();
  const cronOk = h.cronLastRun !== null && now - h.cronLastRun <= 15 * 60_000;
  const ok = h.problems.length === 0;

  return (
    <>
      <View style={[heroSurface, { marginBottom: 16 }]}>
        <Txt style={{ fontSize: 15, fontWeight: "600", color: hero.muted }}>Utenti iscritti</Txt>
        <Txt style={{ marginTop: 2, fontSize: 52, lineHeight: 58, fontWeight: "800", color: "#fff", fontVariant: ["tabular-nums"], letterSpacing: -1 }}>{s.users}</Txt>
        <Txt style={{ color: "rgba(255,255,255,0.8)" }}>
          +{s.users24h} oggi · +{s.users7d} in 7 giorni
        </Txt>
        <View style={{ marginTop: 16, flexDirection: "row", gap: 8 }}>
          {[
            ["Attivi oggi", s.active24h],
            ["Attivi in 7 giorni", s.active7d],
          ].map(([label, n]) => (
            <View key={label} style={{ flex: 1, borderRadius: 16, backgroundColor: hero.tile, paddingHorizontal: 12, paddingVertical: 10 }}>
              <Txt style={{ fontSize: 14, color: hero.muted }}>{label}</Txt>
              <Txt style={{ fontSize: 24, lineHeight: 30, fontWeight: "800", color: "#fff", fontVariant: ["tabular-nums"] }}>{n}</Txt>
            </View>
          ))}
        </View>
      </View>

      {/* segnalazioni da controllare (dalla 0.11.0): la riga porta alla sezione 🚩 */}
      {q.data.openReports ? (
        <Pressable
          onPress={onReports}
          accessibilityRole="button"
          style={({ pressed }) => ({ marginBottom: 12, borderRadius: 16, backgroundColor: c.warnSoft, padding: 16, flexDirection: "row", alignItems: "center", gap: 10, opacity: pressed ? 0.75 : 1 })}
        >
          <Txt style={{ fontSize: 20 }}>🚩</Txt>
          <Txt style={{ flex: 1, fontWeight: "700", color: c.warnInk }}>
            {q.data.openReports === 1 ? "1 segnalazione da controllare" : `${q.data.openReports} segnalazioni da controllare`}
          </Txt>
          <Txt style={{ fontSize: 14, fontWeight: "600", color: c.warnInk }}>Apri</Txt>
        </Pressable>
      ) : null}

      {/* salute in una riga: verde se va tutto bene, altrimenti le cose da guardare */}
      <Pressable
        onPress={() => setSheet("salute")}
        accessibilityRole="button"
        accessibilityLabel={ok ? "Salute: tutto a posto. Apri i controlli" : `Salute: ${h.problems.length} cose da controllare. Apri i controlli`}
        style={({ pressed }) => ({ marginBottom: 24, borderRadius: 16, backgroundColor: ok ? c.upSoft : c.warnSoft, padding: 16, opacity: pressed ? 0.75 : 1 })}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Txt style={{ fontSize: 20 }}>{ok ? "✅" : "⚠️"}</Txt>
          <Txt style={{ flex: 1, fontWeight: "700", color: ok ? c.upInk : c.warnInk }}>
            {ok ? "Tutto a posto" : h.problems.length === 1 ? "1 cosa da controllare" : `${h.problems.length} cose da controllare`}
          </Txt>
          <Txt style={{ fontSize: 14, fontWeight: "600", color: ok ? c.upInk : c.warnInk }}>Dettagli</Txt>
        </View>
        {!ok
          ? h.problems.map((p) => (
              <Txt key={p} style={{ marginTop: 6, marginLeft: 30 }}>
                • {p}
              </Txt>
            ))
          : null}
      </Pressable>

      <Section title="Ultime 24 ore">
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Stat label="Post" value={s.posts24h} detail={`${s.posts} nella stagione`} />
            <Stat label="Aura data" value={s.votes24h} detail="volte" />
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Stat label="Commenti" value={s.comments24h} />
            <Stat label="Nuove amicizie" value={s.friendships24h} />
          </View>
        </View>
      </Section>

      <WeekChart days={week} />

      {/* chi apre l'app, ritorno, percorso del nuovo iscritto e diario del team (dalla 0.30.0) */}
      <GrowthSection />

      <Section title="Altro">
        <RowList>
          <Row icon="🧯" title="Errori" detail={errors.length ? `L'ultimo ${timeAgo(errors[0]!.at, now)}` : "Nessuno negli ultimi 30 giorni"} value={String(errors.length)} onPress={() => setSheet("errori")} />
          <Fact icon="📲" label="Telefoni con le push">{s.pushDevices}</Fact>
        </RowList>
        <Note style={{ alignItems: "center" }}>Webapp e server alla versione {version}</Note>
        {appVersions?.length ? (
          <Note style={{ alignItems: "center" }}>App in uso negli ultimi 30 giorni: {appVersions.map((v) => `${v.version} (${v.users})`).join(", ")}</Note>
        ) : null}
      </Section>

      <Sheet visible={sheet === "salute"} title="Salute" onClose={() => setSheet(null)}>
        <RowList>
          <Check ok={h.dbMs <= 1000} text={`Database: risponde in ${h.dbMs} ms`} />
          <Check ok={cronOk} text={`Cron: ${h.cronLastRun ? `ultimo giro ${timeAgo(h.cronLastRun, now)}` : "nessun giro registrato"}`} />
          <Check ok={h.pendingContributions === 0} text={`Aggiunte di aura da sommare: ${h.pendingContributions}`} />
          <Check ok={h.pendingPush === 0} text={`Push ferme da più di 10 minuti: ${h.pendingPush}`} />
          <Check ok={h.orphanUploads === 0} text={`Foto mai pubblicate da cancellare: ${h.orphanUploads}`} />
          <Check ok={h.errors24h === 0} text={`Errori nelle ultime 24 ore: ${h.errors24h}`} />
          <Check ok={h.pushConfigured} text={h.pushConfigured ? "Push: chiave VAPID presente" : "Push: manca la chiave VAPID"} />
          <Check ok={!!h.appPush?.ios} text={h.appPush?.ios ? "Push app iOS: chiave APNs presente" : "Push app iOS: manca la chiave APNs"} />
          <Check ok={!!h.appPush?.android} text={h.appPush?.android ? "Push app Android: account FCM presente" : "Push app Android: manca l'account FCM"} />
        </RowList>
        <Note>Gli stessi controlli di /salute del bot Telegram.</Note>
      </Sheet>

      <Sheet visible={sheet === "errori"} title="Ultimi errori" onClose={() => setSheet(null)}>
        {errors.length ? (
          <RowList>
            {errors.map((e, i) => (
              <View key={i} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
                <Txt style={{ fontSize: 13, color: c.muted }}>
                  {formatDateTime(e.at)} · {timeAgo(e.at, now)}
                </Txt>
                <Txt style={{ marginTop: 2, fontSize: 13, fontFamily: "Menlo" }}>{e.source}</Txt>
                <Txt style={{ marginTop: 2 }}>{e.message}</Txt>
              </View>
            ))}
          </RowList>
        ) : (
          <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
            <Txt style={{ color: c.muted }}>Nessun errore negli ultimi 30 giorni.</Txt>
          </View>
        )}
      </Sheet>
    </>
  );
}

/** Controllo con icona e parola, mai solo il colore. */
function Check({ ok, text }: { ok: boolean; text: string }) {
  return (
    <View accessible accessibilityLabel={`${ok ? "A posto" : "Da controllare"}: ${text}`} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
      <Txt style={{ fontSize: 18 }}>{ok ? "✅" : "⚠️"}</Txt>
      <Txt style={{ flex: 1 }}>{text}</Txt>
    </View>
  );
}

const METRICS = [
  { value: "active", label: "Attivi" },
  { value: "users", label: "Iscritti" },
  { value: "posts", label: "Post" },
  { value: "votes", label: "Aura" },
] as const;
type Metric = (typeof METRICS)[number]["value"];

/** Una serie alla volta: barre col viola del marchio, il giorno toccato in evidenza col suo numero. */
function WeekChart({ days }: { days: AdminWeekDay[] }) {
  const c = useColors();
  const [metric, setMetric] = useState<Metric>("active");
  const [picked, setPicked] = useState<number | null>(null);
  if (!days.length) return null;
  const max = Math.max(1, ...days.map((d) => d[metric]));
  const total = days.reduce((sum, d) => sum + d[metric], 0);
  const shown = picked ?? days.length - 1;
  const day = days[shown]!;

  return (
    <Section title="Ultimi 7 giorni">
      <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
        <Segmented<Metric> label="Cosa mostrare nel grafico" value={metric} onChange={setMetric} options={METRICS.map((m) => ({ value: m.value, label: m.label }))} />
        <View style={{ marginTop: 14, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
          <Txt style={{ color: c.muted }}>
            {day.label}: <Txt style={{ fontWeight: "700", color: c.ink }}>{day[metric]}</Txt>
          </Txt>
          <Txt style={{ fontSize: 14, color: c.muted }}>{total} in 7 giorni</Txt>
        </View>
        <View style={{ marginTop: 12, height: 130, flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
          {days.map((d, i) => (
            <Pressable
              key={d.start}
              onPress={() => setPicked(i)}
              accessibilityRole="button"
              accessibilityLabel={`${d.label}: ${d[metric]}`}
              style={{ flex: 1, height: "100%", justifyContent: "flex-end" }}
            >
              <View
                style={{
                  height: `${Math.max(d[metric] ? 4 : 1, (d[metric] / max) * 100)}%`,
                  borderTopLeftRadius: 6,
                  borderTopRightRadius: 6,
                  backgroundColor: c.brand,
                  opacity: i === shown ? 1 : 0.4,
                }}
              />
            </Pressable>
          ))}
        </View>
        <View style={{ marginTop: 6, flexDirection: "row", gap: 6, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 6 }}>
          {days.map((d, i) => (
            <Txt key={d.start} style={{ flex: 1, textAlign: "center", fontSize: 13, fontWeight: i === shown ? "700" : "400", color: i === shown ? c.ink : c.muted }}>
              {d.label.split(" ")[0]}
            </Txt>
          ))}
        </View>
      </View>
    </Section>
  );
}

