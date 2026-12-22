import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { TASK_TITLE_MAX } from "../../shared/schemas";
import type {
  AdminAction,
  AdminActiveDay,
  AdminFunnel,
  AdminLabel,
  AdminReport,
  AdminTask,
  AdminTeamMember,
  AdminTaskStatus,
  AdminUserFilter,
  AdminUserInfo,
  AdminUserReport,
  AdminUserRow,
  AdminUserSort,
  AdminWeekDay,
} from "../../shared/types";
import {
  useAdminAccess,
  useAdminActions,
  useAdminBoard,
  useAdminCommunity,
  useAdminGrowth,
  useAdminModeration,
  useAdminOverview,
  useAdminUser,
  useAdminUserList,
  useAdminUserSearch,
  useAdminUsers,
  useCreateLabel,
  useCreateTask,
  useDeleteLabel,
  useDeleteTask,
  useDeleteUser,
  useSetUserFlag,
  useSuspendUser,
  useUpdateTask,
} from "../../common/admin";
import { useAdminReports, useResolveReport } from "../../common/reports";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { UserName } from "../components/Badges";
import { Hero, HeroLabel, heroNumberClass } from "../components/Hero";
import { Button, Card, EmptyState, ErrorBox, Field, FullScreenSpinner, Notice, Page, RowList, Section, Segmented, Spinner, Toggle, TopBar, chipClass, cx, inputClass, noAutofill } from "../components/ui";
import { timeAgo, useNow } from "../lib/time";
import { useToast } from "../lib/toast";
import { useMe } from "../api/auth";
import { ErrorPage } from "./ErrorPage";

/**
 * Dashboard admin (dalla 2.8.0): quello che fa il bot Telegram, in una pagina.
 * La vedono solo gli username in ADMIN_USERNAMES e chi un admin ha aggiunto (dalla 2.29.0); per gli altri è «Pagina non trovata», come un indirizzo che non esiste.
 */

const TABS = ["panoramica", "segnalazioni", "bacheca", "utenti", "community"] as const;
type Tab = (typeof TABS)[number];
// le segnalazioni con la sola bandierina: cinque parole non ci stanno su un telefono
const TAB_LABELS: Record<Tab, ReactNode> = {
  panoramica: "Stato",
  segnalazioni: (
    <>
      <span aria-hidden>🚩</span>
      <span className="sr-only">Segnalazioni</span>
    </>
  ),
  bacheca: "Bacheca",
  utenti: "Utenti",
  community: "Post",
};

export function AdminPage() {
  const access = useAdminAccess();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.includes(params.get("vista") as Tab) ? (params.get("vista") as Tab) : "panoramica";
  const setTab = (t: Tab) =>
    setParams(
      (p) => {
        if (t === "panoramica") p.delete("vista");
        else p.set("vista", t);
        return p;
      },
      { replace: true, preventScrollReset: true },
    );

  if (access.isPending) return <FullScreenSpinner />;
  if (access.data !== true) return <ErrorPage notFound />;

  return (
    <>
      <TopBar title="Dashboard admin" back="/impostazioni" />
      <Page className={cx("pt-0", tab === "bacheca" && "lg:max-w-6xl")}>
        <div className="mb-5">
          <Segmented label="Sezione della dashboard" value={tab} onChange={setTab} options={TABS.map((t) => ({ value: t, label: TAB_LABELS[t] }))} />
        </div>
        {tab === "panoramica" && <OverviewTab onReports={() => setTab("segnalazioni")} />}
        {tab === "segnalazioni" && <ReportsTab />}
        {tab === "bacheca" && <BoardTab />}
        {tab === "utenti" && <UsersTab />}
        {tab === "community" && <CommunityTab />}
      </Page>
    </>
  );
}

function Loading() {
  return (
    <div className="grid place-items-center py-10 text-brand-ink">
      <Spinner />
    </div>
  );
}

// con l'anno dalla 2.32.1: «03/01» da solo non diceva di che anno era l'iscrizione
const dateTime = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const formatDateTime = (ms: number) => dateTime.format(new Date(ms));

/** Stato con icona e parola, mai solo il colore. */
function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex min-h-12 items-center gap-3 px-4 py-2.5">
      <span aria-hidden className="text-lg">
        {ok ? "✅" : "⚠️"}
      </span>
      <span className="sr-only">{ok ? "A posto:" : "Da controllare:"}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Stato: numeri, grafico, salute, errori
// ---------------------------------------------------------------------------

function OverviewTab({ onReports }: { onReports: () => void }) {
  const q = useAdminOverview();
  const now = useNow();
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => void q.refetch()} />;
  const { stats: s, week, health: h, errors } = q.data;
  const cronOk = h.cronLastRun !== null && now - h.cronLastRun <= 15 * 60_000;

  return (
    <>
      <Hero>
        <HeroLabel>Utenti iscritti</HeroLabel>
        <p className={cx(heroNumberClass, "mt-1")}>{s.users}</p>
        <p className="mt-2 text-base text-white/80">
          +{s.users24h} nelle ultime 24 ore · +{s.users7d} in 7 giorni
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-white/10 px-3 py-2.5">
            <p className="text-sm text-white/75">Hanno partecipato oggi</p>
            <p className="text-2xl font-extrabold tabular-nums">{s.active24h}</p>
          </div>
          <div className="rounded-2xl bg-white/10 px-3 py-2.5">
            <p className="text-sm text-white/75">Hanno partecipato in 7 giorni</p>
            <p className="text-2xl font-extrabold tabular-nums">{s.active7d}</p>
          </div>
        </div>
      </Hero>

      {!!q.data.openReports && (
        <button type="button" onClick={onReports} className="mb-4 flex min-h-13 w-full items-center gap-3 rounded-2xl bg-warn-soft px-4 py-3 text-left font-bold text-warn-ink">
          <span aria-hidden>🚩</span>
          <span className="flex-1">
            {q.data.openReports === 1 ? "1 segnalazione da controllare" : `${q.data.openReports} segnalazioni da controllare`}
          </span>
          <span aria-hidden>›</span>
        </button>
      )}

      <Section title="Salute">
        {h.problems.length ? (
          <div className="mb-2 rounded-2xl bg-warn-soft p-4">
            <p className="font-bold text-warn-ink">⚠️ Da controllare</p>
            <ul className="mt-1 list-disc pl-5 text-base">
              {h.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="mb-2">
            <Notice icon={<span aria-hidden>✅</span>}>Tutto a posto.</Notice>
          </div>
        )}
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card text-base">
          <Check ok={h.dbMs <= 1000}>Database: risponde in {h.dbMs} ms</Check>
          <Check ok={cronOk}>Cron: {h.cronLastRun ? `ultimo giro ${timeAgo(h.cronLastRun, now)}` : "nessun giro registrato"}</Check>
          <Check ok={h.pendingContributions === 0}>Aggiunte di aura da sommare: {h.pendingContributions}</Check>
          <Check ok={h.pendingPush === 0}>Push ferme da più di 10 minuti: {h.pendingPush}</Check>
          <Check ok={h.orphanUploads === 0}>Foto mai pubblicate da cancellare: {h.orphanUploads}</Check>
          <Check ok={h.errors24h === 0}>Errori nelle ultime 24 ore: {h.errors24h}</Check>
          <Check ok={h.pushConfigured}>{h.pushConfigured ? "Push: chiave VAPID presente" : "Push: manca la chiave VAPID"}</Check>
          <Check ok={!!h.appPush?.ios}>{h.appPush?.ios ? "Push app iOS: chiave APNs presente" : "Push app iOS: manca la chiave APNs"}</Check>
          <Check ok={!!h.appPush?.android}>{h.appPush?.android ? "Push app Android: account FCM presente" : "Push app Android: manca l'account FCM"}</Check>
        </ul>
      </Section>

      <Section title="Ultime 24 ore">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="Post della stagione" value={s.posts} detail={`+${s.posts24h} oggi, +${s.posts7d} in 7 giorni`} />
          <Stat label="Aura data" value={s.votes24h} detail="volte" />
          <Stat label="Commenti" value={s.comments24h} />
          <Stat label="Nuove amicizie" value={s.friendships24h} />
          <Stat label="Dispositivi con le push" value={s.pushDevices} detail="in tutto" />
          <Stat label="Gruppi" value={s.groups} detail="in tutto" />
        </div>
      </Section>

      <WeekChart days={week} />

      <GrowthSections />

      <Section title="Ultimi errori">
        {errors.length ? (
          <RowList>
            {errors.map((e, i) => (
              <div key={i} className="px-4 py-3">
                <p className="text-sm text-muted">
                  {formatDateTime(e.at)} · {timeAgo(e.at, now)}
                </p>
                <p className="mt-0.5 font-mono text-sm break-all">{e.source}</p>
                <p className="text-base break-words">{e.message}</p>
              </div>
            ))}
          </RowList>
        ) : (
          <Card className="p-4 text-base text-muted">Nessun errore negli ultimi 30 giorni.</Card>
        )}
      </Section>

      <ActionsLog />

      {q.data.appVersions?.length ? (
        <p className="mb-2 px-1 text-center text-sm text-muted">
          App in uso negli ultimi 30 giorni: {q.data.appVersions.map((v) => `${v.version} (${v.users})`).join(", ")}
        </p>
      ) : null}
      <p className="px-1 text-center text-sm text-muted">
        Versione {q.data.version}
        {q.data.build !== "dev" && ` · build del ${formatDateTime(Date.parse(q.data.build))}`}
      </p>
    </>
  );
}

// ---------------------------------------------------------------------------
// Segnalazioni (dalla 2.16.0): vanno controllate entro 24 ore (lo promettono i Termini d'uso)
// ---------------------------------------------------------------------------

const KIND_LABEL: Record<AdminReport["kind"], string> = { post: "Post", comment: "Commento", user: "Persona", vote: "Aura data" };
// cosa toglie «Togli» (per l'aura data, dalla 2.19.0, solo quell'aura: chi l'ha data resta)
const REMOVE_WHAT: Record<Exclude<AdminReport["kind"], "user">, { label: string; done: string }> = {
  post: { label: "il post", done: "Post tolto." },
  comment: { label: "il commento", done: "Commento tolto." },
  vote: { label: "l'aura", done: "Aura tolta: la persona del post torna com'era." },
};

// foto profilo segnalata dal controllo automatico (dalla 2.36.0)
const REMOVE_AVATAR = { label: "la foto profilo", done: "Foto profilo tolta." };

function ReportsTab() {
  const [open, setOpen] = useState(true);
  const q = useAdminReports(open);
  return (
    <>
      <div className="mb-4">
        <Segmented
          label="Quali segnalazioni"
          value={open ? "aperte" : "chiuse"}
          onChange={(v) => setOpen(v === "aperte")}
          options={[
            { value: "aperte", label: "Da controllare" },
            { value: "chiuse", label: "Chiuse" },
          ]}
        />
      </div>
      {q.isPending && <Loading />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => void q.refetch()} />}
      {!q.isError && q.data?.length === 0 && (
        <EmptyState emoji={open ? "🕊️" : "🗂️"} title={open ? "Nessuna segnalazione da controllare" : "Nessuna segnalazione chiusa"}>
          {open ? "Quando qualcuno segnala un post, un commento o una persona, o il controllo automatico ha un dubbio su una foto, arriva qui e su Telegram." : undefined}
        </EmptyState>
      )}
      <div className="space-y-3">
        {q.data?.map((r) => (
          <ReportCard key={r.id} r={r} />
        ))}
      </div>
    </>
  );
}

/** Le foto del post segnalato (dalla 2.36.0), coperte finché non le si vuole vedere: possono essere brutte. */
function ReportMedia({ r }: { r: AdminReport }) {
  const [shown, setShown] = useState(false);
  if (r.media.length === 0) return null;
  if (!shown)
    return (
      <Button size="sm" variant="secondary" onClick={() => setShown(true)}>
        👁️ Mostra {r.media.length > 1 ? `foto e video (${r.media.length})` : r.media[0]!.type === "video" ? "il video" : "la foto"}
      </Button>
    );
  return (
    <div className="space-y-2">
      {r.media.map((m, i) =>
        m.type === "video" ? (
          <video key={m.url} src={m.url} controls playsInline preload="metadata" className="max-h-96 w-full rounded-xl bg-fill" />
        ) : (
          <img key={m.url} src={m.url} alt={`Foto segnalata ${i + 1}`} className="max-h-96 w-full rounded-xl bg-fill object-contain" />
        ),
      )}
      <Button size="sm" variant="secondary" onClick={() => setShown(false)}>
        Nascondi
      </Button>
    </div>
  );
}

function ReportCard({ r }: { r: AdminReport }) {
  const now = useNow();
  const resolve = useResolveReport();
  const toast = useToast();
  const who = r.targetUser?.displayName ?? "account eliminato";
  const late = r.status === "open" && now - r.createdAt > 24 * 60 * 60_000;
  const act = (action: "remove" | "delete_account" | "dismiss", question: string | null, done: string) => {
    if (question && !confirm(question)) return;
    resolve.mutate({ id: r.id, action }, { onSuccess: () => toast({ message: done }) });
  };
  const removeWhat = r.kind !== "user" ? REMOVE_WHAT[r.kind] : r.auto ? REMOVE_AVATAR : null;
  const link = r.kind === "user" ? (r.targetUser ? `/u/${r.targetUser.id}` : null) : r.postId && (r.exists || r.kind === "vote") ? `/p/${r.postId}` : null;

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-bad-soft px-2.5 py-0.5 font-bold text-bad-ink">{r.kind === "user" && r.auto ? "Foto profilo" : KIND_LABEL[r.kind]}</span>
        <span className="font-semibold">{r.reasonLabel}</span>
        <span className={cx("ml-auto", late ? "font-bold text-bad-ink" : "text-muted")}>
          {late && "⏰ "}
          {timeAgo(r.createdAt, now)}
        </span>
      </div>

      <div className="flex items-center gap-3">
        {r.targetUser && <Avatar user={r.targetUser} size={40} />}
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">{who}</p>
          {r.targetUser && <p className="text-sm text-muted">@{r.targetUser.username}</p>}
        </div>
        {link && (
          <Link to={link} className="text-base font-semibold text-brand-ink">
            Apri
          </Link>
        )}
      </div>

      {r.snapshot && (
        <blockquote className="rounded-xl bg-fill px-3 py-2 text-base whitespace-pre-wrap [overflow-wrap:anywhere]">{r.snapshot}</blockquote>
      )}
      <ReportMedia r={r} />
      {!r.exists && (r.kind !== "user" || r.auto) && <p className="text-sm text-muted">{r.kind === "vote" ? "Quest'aura non c'è più: è stata tolta o cambiata." : "Il contenuto non c'è più."}</p>}
      {r.note && (
        <p className="text-base">
          <span className="text-muted">Nota: </span>
          {r.note}
        </p>
      )}
      <p className="text-sm text-muted">
        {r.auto ? "🤖 Controllo automatico delle foto" : `Segnalato da ${r.reporter ? `@${r.reporter.username}` : "un account eliminato"}`}
        {r.sameTarget > 1 && ` · ${r.sameTarget} segnalazioni aperte su questo contenuto`}
      </p>

      {r.status === "open" ? (
        <div className="flex flex-wrap gap-2">
          {removeWhat && r.exists && (
            <Button
              size="sm"
              variant="danger"
              loading={resolve.isPending && resolve.variables?.action === "remove"}
              disabled={resolve.isPending}
              onClick={() => act("remove", `Togliere ${removeWhat.label} di ${who}? Non si può annullare.`, removeWhat.done)}
            >
              Togli {removeWhat.label}
            </Button>
          )}
          {r.targetUser && (
            <Button
              size="sm"
              variant="danger"
              loading={resolve.isPending && resolve.variables?.action === "delete_account"}
              disabled={resolve.isPending}
              onClick={() =>
                act(
                  "delete_account",
                  `Eliminare l'account di ${who} (@${r.targetUser!.username})? Spariscono per sempre profilo, post, commenti e amicizie. Non si può annullare.`,
                  "Account eliminato.",
                )
              }
            >
              Elimina l'account
            </Button>
          )}
          <Button size="sm" variant="secondary" disabled={resolve.isPending} onClick={() => act("dismiss", null, "Segnalazione chiusa: lasciato tutto com'è.")}>
            Va bene così
          </Button>
        </div>
      ) : (
        <p className="text-sm font-semibold">
          {r.status === "removed" ? "🗑️ Tolto" : "👌 Lasciato com'è"}
          {r.resolvedBy && ` da ${r.resolvedBy}`}
          {r.resolvedAt && ` · ${formatDateTime(r.resolvedAt)}`}
        </p>
      )}
      {resolve.error && <ErrorBox error={resolve.error} />}
    </Card>
  );
}

function Stat({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return (
    <Card className="px-4 py-3">
      <p className="text-sm text-muted">{label}</p>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      {detail && <p className="text-sm text-muted">{detail}</p>}
    </Card>
  );
}

const METRICS = [
  { key: "users", label: "Iscritti" },
  { key: "active", label: "Attivi" },
  { key: "posts", label: "Post" },
  { key: "votes", label: "Aura data" },
] as const;
type Metric = (typeof METRICS)[number]["key"];

/** Una serie alla volta, scelta coi chip: barre col colore del marchio, valore al tocco e tabella per i lettori di schermo. */
function WeekChart({ days }: { days: AdminWeekDay[] }) {
  const [metric, setMetric] = useState<Metric>("active");
  const [picked, setPicked] = useState<number | null>(null);
  const label = METRICS.find((m) => m.key === metric)!.label;
  const max = Math.max(1, ...days.map((d) => d[metric]));
  const total = days.reduce((sum, d) => sum + d[metric], 0);
  const shown = picked ?? days.length - 1;
  const day = days[shown]!;

  return (
    <Section title="Ultimi 7 giorni">
      <Card className="p-4">
        <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
          {METRICS.map((m) => (
            <button key={m.key} type="button" aria-pressed={metric === m.key} className={chipClass(metric === m.key)} onClick={() => setMetric(m.key)}>
              {m.label}
            </button>
          ))}
        </div>
        <p className="text-base">
          <span className="font-bold">{label}</span> · {total} in 7 giorni
        </p>
        <p className="mb-3 text-sm text-muted" aria-live="polite">
          {day.label}: <span className="font-semibold text-ink tabular-nums">{day[metric]}</span>
        </p>
        <div className="flex h-36 items-end gap-0.5" aria-hidden>
          {days.map((d, i) => (
            <button
              key={d.start}
              type="button"
              tabIndex={-1}
              onClick={() => setPicked(i)}
              onMouseEnter={() => setPicked(i)}
              className="group flex h-full flex-1 flex-col justify-end px-1"
            >
              <span
                className={cx("block w-full rounded-t-[4px] transition-[height,background-color] duration-500 ease-spring", i === shown ? "bg-brand" : "bg-brand/45 group-hover:bg-brand/70")}
                style={{ height: `${Math.max(d[metric] ? 4 : 1, (d[metric] / max) * 100)}%` }}
              />
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex gap-0.5 border-t border-line pt-1.5" aria-hidden>
          {days.map((d, i) => (
            <span key={d.start} className={cx("flex-1 text-center text-sm", i === shown ? "font-semibold text-ink" : "text-muted")}>
              {d.label.split(" ")[0]}
            </span>
          ))}
        </div>
        <table className="sr-only">
          <caption>{label} negli ultimi 7 giorni</caption>
          <tbody>
            {days.map((d) => (
              <tr key={d.start}>
                <th scope="row">{d.label}</th>
                <td>{d[metric]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Crescita (dalla 2.33.0): chi apre l'app, ritorno dopo l'iscrizione, percorso del nuovo iscritto
// ---------------------------------------------------------------------------

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

function GrowthSections() {
  const q = useAdminGrowth();
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => void q.refetch()} />;
  const g = q.data;
  return (
    <>
      <Section title="Chi apre l'app">
        <div className="mb-2 grid grid-cols-3 gap-2">
          <Stat label="Oggi" value={g.today} />
          <Stat label="7 giorni" value={g.week} />
          <Stat label="30 giorni" value={g.month} />
        </div>
        <ActiveDaysChart days={g.days} />
        <p className="mt-1.5 px-1 text-sm text-muted">Conta chi ha aperto l'app o il sito, anche senza scrivere o dare aura.</p>
      </Section>
      <RetentionSection weeks={g.retention} />
      <FunnelSection recent={g.funnel.recent} all={g.funnel.all} />
    </>
  );
}

const DAY_SERIES = [
  { key: "active", label: "Persone" },
  { key: "signups", label: "Iscritti" },
] as const;

/** 30 barre, una serie alla volta; valore del giorno al tocco e tabella per i lettori di schermo. */
function ActiveDaysChart({ days }: { days: AdminActiveDay[] }) {
  const [metric, setMetric] = useState<(typeof DAY_SERIES)[number]["key"]>("active");
  const [picked, setPicked] = useState<number | null>(null);
  const label = DAY_SERIES.find((m) => m.key === metric)!.label;
  const max = Math.max(1, ...days.map((d) => d[metric]));
  const shown = picked ?? days.length - 1;
  const day = days[shown]!;
  return (
    <Card className="p-4">
      <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
        {DAY_SERIES.map((m) => (
          <button key={m.key} type="button" aria-pressed={metric === m.key} className={chipClass(metric === m.key)} onClick={() => setMetric(m.key)}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="mb-3 text-sm text-muted" aria-live="polite">
        {day.label}: <span className="font-semibold text-ink tabular-nums">{day[metric]}</span>
      </p>
      <div className="flex h-32 items-end" aria-hidden>
        {days.map((d, i) => (
          <button
            key={d.day}
            type="button"
            tabIndex={-1}
            onClick={() => setPicked(i)}
            onMouseEnter={() => setPicked(i)}
            className="group flex h-full flex-1 flex-col justify-end px-px"
          >
            <span
              className={cx(
                "block w-full rounded-t-[3px] transition-[height,background-color] duration-500 ease-spring",
                i === shown ? "bg-brand" : "bg-brand/45 group-hover:bg-brand/70",
              )}
              style={{
                height: `${Math.max(d[metric] ? 4 : 1, (d[metric] / max) * 100)}%`,
              }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between border-t border-line pt-1.5 text-sm text-muted" aria-hidden>
        <span>{days[0]!.label.split(" ")[1]}</span>
        <span>{days[15]!.label.split(" ")[1]}</span>
        <span>oggi</span>
      </div>
      <table className="sr-only">
        <caption>{label} negli ultimi 30 giorni</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}>
              <th scope="row">{d.label}</th>
              <td>{d[metric]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function RetentionSection({
  weeks,
}: {
  weeks: Array<{
    week: string;
    label: string;
    users: number;
    d1: number | null;
    d7: number | null;
    d30: number | null;
  }>;
}) {
  const cell = (n: number | null, of: number) =>
    n === null ? (
      <span className="text-muted">—</span>
    ) : (
      <>
        <span className="font-semibold">{pct(n, of)}%</span>
        <span className="block text-sm text-muted">
          {n} su {of}
        </span>
      </>
    );
  const rows = weeks.filter((w) => w.users > 0).reverse();
  return (
    <Section title="Ritorno dopo l'iscrizione">
      {rows.length ? (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-base tabular-nums">
            <thead>
              <tr className="border-b border-line text-left text-sm text-muted">
                <th scope="col" className="px-4 py-2 font-semibold">
                  Iscritti
                </th>
                <th scope="col" className="px-2 py-2 text-right font-semibold">
                  1 giorno
                </th>
                <th scope="col" className="px-2 py-2 text-right font-semibold">
                  7 giorni
                </th>
                <th scope="col" className="px-4 py-2 text-right font-semibold">
                  30 giorni
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((w) => (
                <tr key={w.week}>
                  <th scope="row" className="px-4 py-2 text-left font-normal">
                    <span className="font-semibold">{w.users}</span>
                    <span className="block text-sm text-muted">sett. {w.label}</span>
                  </th>
                  <td className="px-2 py-2 text-right">{cell(w.d1, w.users)}</td>
                  <td className="px-2 py-2 text-right">{cell(w.d7, w.users)}</td>
                  <td className="px-4 py-2 text-right">{cell(w.d30, w.users)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <Card className="p-4 text-base text-muted">Nessun iscritto nelle ultime 8 settimane.</Card>
      )}
      <p className="mt-1.5 px-1 text-sm text-muted">
        Per ogni settimana d'iscrizione, quanti hanno riaperto l'app almeno 1, 7 o 30 giorni dopo essersi iscritti. «—»: è ancora presto per dirlo.
      </p>
    </Section>
  );
}

const FUNNEL_STEPS: Array<{
  key: Exclude<keyof AdminFunnel, "users">;
  label: string;
}> = [
  { key: "friend", label: "Ha almeno un amico" },
  { key: "gaveAura", label: "Ha dato aura" },
  { key: "posted", label: "Ha scritto un post" },
  { key: "notifications", label: "Ha attivato le notifiche" },
];

function FunnelSection({ recent, all }: { recent: AdminFunnel; all: AdminFunnel }) {
  const [period, setPeriod] = useState<"recenti" | "tutti">("recenti");
  const f = period === "recenti" ? recent : all;
  return (
    <Section title="Percorso del nuovo iscritto">
      <div className="mb-3">
        <Segmented
          label="Quali iscritti"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "recenti", label: "Ultimi 30 giorni" },
            { value: "tutti", label: "Da sempre" },
          ]}
        />
      </div>
      <Card className="space-y-3 p-4">
        <p className="text-base">
          <span className="font-bold tabular-nums">{f.users}</span> iscritti
        </p>
        {FUNNEL_STEPS.map((step) => (
          <div key={step.key}>
            <div className="flex items-baseline justify-between gap-3 text-base">
              <span>{step.label}</span>
              <span className="shrink-0 tabular-nums">
                <span className="font-semibold">{pct(f[step.key], f.users)}%</span>
                <span className="text-sm text-muted"> · {f[step.key]}</span>
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-fill" aria-hidden>
              <div className="h-full rounded-full bg-brand transition-[width] duration-500 ease-spring" style={{ width: `${pct(f[step.key], f.users)}%` }} />
            </div>
          </div>
        ))}
      </Card>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Diario delle azioni del team (dalla 2.33.0)
// ---------------------------------------------------------------------------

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
  report_delete_account: {
    icon: "🗑️",
    text: "ha eliminato, da una segnalazione, l'account di",
  },
};

function ActionRow({ a, now }: { a: AdminAction; now: number }) {
  const l = ACTION_LABELS[a.action] ?? { icon: "•", text: a.action };
  return (
    <div className="flex gap-3 px-4 py-3">
      <span aria-hidden className="mt-0.5 shrink-0">
        {l.icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-base break-words">
          <span className="font-semibold">{a.adminName}</span> {l.text} <span className="font-semibold">{a.targetName ?? "qualcuno"}</span>
        </p>
        {a.detail && <p className="text-sm break-words text-muted">{a.detail}</p>}
        <p className="text-sm text-muted">
          {timeAgo(a.at, now)} · {formatDateTime(a.at)}
        </p>
      </div>
    </div>
  );
}

function ActionsLog() {
  const q = useAdminActions();
  const now = useNow();
  const [all, setAll] = useState(false);
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => void q.refetch()} />;
  const shown = all ? q.data : q.data.slice(0, 8);
  return (
    <Section title="Diario del team">
      {q.data.length ? (
        <>
          <RowList>
            {shown.map((a) => (
              <ActionRow key={a.id} a={a} now={now} />
            ))}
          </RowList>
          {q.data.length > shown.length && (
            <Button variant="ghost" size="sm" className="mt-1 w-full" onClick={() => setAll(true)}>
              Mostra tutte ({q.data.length})
            </Button>
          )}
        </>
      ) : (
        <Card className="p-4 text-base text-muted">
          Ancora nessuna azione registrata: da qui in poi compaiono verifiche, admin, sospensioni, eliminazioni e segnalazioni decise.
        </Card>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Bacheca
// ---------------------------------------------------------------------------

const PRIORITIES = [
  { icon: "🔴", label: "Urgente", tone: "bg-bad-soft text-bad-ink" },
  { icon: "🟠", label: "Alta", tone: "bg-warn-soft text-warn-ink" },
  { icon: "⚪", label: "Normale", tone: "bg-ink/[.07] text-muted" },
  { icon: "🔵", label: "Bassa", tone: "bg-info-soft text-info-ink" },
] as const;

const COLUMNS: Array<{ status: AdminTaskStatus; icon: string; label: string }> = [
  { status: "todo", icon: "📋", label: "Da fare" },
  { status: "doing", icon: "🔨", label: "In corso" },
  { status: "done", icon: "✅", label: "Fatto negli ultimi 7 giorni" },
];

function PriorityPill({ p }: { p: number }) {
  const pr = PRIORITIES[p] ?? PRIORITIES[2];
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-semibold", pr.tone)}>
      <span aria-hidden>{pr.icon}</span>
      {pr.label}
    </span>
  );
}

function LabelPill({ l }: { l: AdminLabel }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ink/[.07] px-2 py-0.5 text-sm">
      <span aria-hidden>{l.emoji}</span>
      {l.name}
    </span>
  );
}

function BoardTab() {
  const q = useAdminBoard();
  const [filter, setFilter] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [hidden, setHidden] = useState<Set<number>>(new Set());

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => void q.refetch()} />;
  const { tasks, labels, team } = q.data;
  const visible = tasks.filter((t) => !hidden.has(t.id) && (filter === null || t.labels.some((l) => l.id === filter)));

  return (
    <>
      <NewTaskForm labels={labels} />

      {labels.length > 0 && (
        <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filtra per etichetta">
          <button type="button" aria-pressed={filter === null} className={chipClass(filter === null)} onClick={() => setFilter(null)}>
            Tutte
          </button>
          {labels.map((l) => (
            <button key={l.id} type="button" aria-pressed={filter === l.id} className={chipClass(filter === l.id)} onClick={() => setFilter(filter === l.id ? null : l.id)}>
              <span aria-hidden>{l.emoji}</span> {l.name}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-x-4 lg:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = visible.filter((t) => t.status === col.status);
          return (
            <Section
              key={col.status}
              title={
                <>
                  <span aria-hidden>{col.icon}</span> {col.label} <span className="font-normal text-muted tabular-nums">({list.length})</span>
                </>
              }
            >
              {list.length ? (
                <div className="space-y-2">
                  {list.map((t) => (
                    <TaskCard
                      key={t.id}
                      task={t}
                      labels={labels}
                      open={open === t.id}
                      onToggle={() => setOpen(open === t.id ? null : t.id)}
                      onHide={(hide) =>
                        setHidden((prev) => {
                          const next = new Set(prev);
                          if (hide) next.add(t.id);
                          else next.delete(t.id);
                          return next;
                        })
                      }
                    />
                  ))}
                </div>
              ) : (
                <Card className="p-4 text-base text-muted">Niente.</Card>
              )}
            </Section>
          );
        })}
      </div>

      <LabelsSection labels={labels} />
      <TeamSection team={team} />
      <p className="px-1 text-center text-sm text-muted">È la stessa bacheca del bot Telegram: le modifiche si vedono anche lì.</p>
    </>
  );
}

function NewTaskForm({ labels }: { labels: AdminLabel[] }) {
  const create = useCreateTask();
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState(2);
  const [picked, setPicked] = useState<number[]>([]);
  const [error, setError] = useState<string>();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = title.replace(/\s+/g, " ").trim();
    if (!clean) return setError("Scrivi cosa c'è da fare.");
    setError(undefined);
    create.mutate(
      { title: clean, priority, labelIds: picked },
      {
        onSuccess: () => {
          setTitle("");
          setPriority(2);
          setPicked([]);
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <Section title="Nuova attività">
      <form onSubmit={submit} autoComplete="off" className="space-y-4 rounded-2xl bg-card p-4">
        <Field
          label="Cosa c'è da fare"
          value={title}
          maxLength={TASK_TITLE_MAX}
          placeholder="Es. Sistemare il login su Android"
          onChange={(e) => setTitle(e.target.value)}
          error={error}
        />
        <div>
          <p className="mb-1.5 text-base font-semibold">Priorità</p>
          <PriorityPicker value={priority} onChange={setPriority} />
        </div>
        {labels.length > 0 && (
          <div>
            <p className="mb-1.5 text-base font-semibold">Etichette</p>
            <LabelPicker labels={labels} value={picked} onChange={setPicked} />
          </div>
        )}
        <Button type="submit" loading={create.isPending} className="w-full sm:w-auto">
          Aggiungi
        </Button>
      </form>
    </Section>
  );
}

function PriorityPicker({ value, onChange }: { value: number; onChange: (p: number) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Priorità">
      {PRIORITIES.map((p, i) => (
        <button key={p.label} type="button" role="radio" aria-checked={value === i} className={chipClass(value === i)} onClick={() => onChange(i)}>
          <span aria-hidden>{p.icon}</span> {p.label}
        </button>
      ))}
    </div>
  );
}

function LabelPicker({ labels, value, onChange }: { labels: AdminLabel[]; value: number[]; onChange: (ids: number[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Etichette">
      {labels.map((l) => {
        const on = value.includes(l.id);
        return (
          <button key={l.id} type="button" aria-pressed={on} className={chipClass(on)} onClick={() => onChange(on ? value.filter((id) => id !== l.id) : [...value, l.id])}>
            <span aria-hidden>{l.emoji}</span> {l.name}
          </button>
        );
      })}
    </div>
  );
}

function TaskCard({
  task: t,
  labels,
  open,
  onToggle,
  onHide,
}: {
  task: AdminTask;
  labels: AdminLabel[];
  open: boolean;
  onToggle: () => void;
  onHide: (hide: boolean) => void;
}) {
  const update = useUpdateTask();
  const remove = useDeleteTask();
  const { data: me } = useMe();
  const toast = useToast();
  const change = (v: Parameters<typeof update.mutate>[0]) => update.mutate(v, { onError: (err) => toast({ message: err.message }) });

  const del = () => {
    onHide(true);
    toast({
      message: `Eliminata «${t.title.length > 30 ? `${t.title.slice(0, 29)}…` : t.title}»`,
      actionLabel: "Annulla",
      onAction: () => onHide(false),
      onExpire: () => remove.mutate(t.id, { onError: () => onHide(false) }),
    });
  };

  return (
    <article className="overflow-hidden rounded-2xl bg-card">
      <button type="button" onClick={onToggle} aria-expanded={open} className="block w-full px-4 py-3 text-left transition-colors hover:bg-fill/60 active:bg-fill">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm text-muted tabular-nums">#{t.id}</span>
          {t.priority !== 2 && <PriorityPill p={t.priority} />}
          {t.labels.map((l) => (
            <LabelPill key={l.id} l={l} />
          ))}
        </div>
        <p className="mt-1 text-base font-semibold break-words">{t.title}</p>
        <p className="mt-0.5 text-sm text-muted">
          {t.assigneeName ? (t.status === "done" ? `Fatta da ${t.assigneeName}` : `Ci lavora ${t.assigneeName}`) : `Aggiunta da ${t.createdByName}`} · {timeAgo(t.updatedAt)}
        </p>
      </button>
      {open && (
        <div className="space-y-4 border-t border-line px-4 py-4">
          <div className="flex flex-wrap gap-2">
            {t.status === "todo" && (
              <>
                <Button size="sm" variant="secondary" onClick={() => change({ id: t.id, status: "doing" })}>
                  🙋 Prendo io
                </Button>
                <Button size="sm" variant="secondary" onClick={() => change({ id: t.id, status: "done" })}>
                  ✅ Fatto
                </Button>
              </>
            )}
            {t.status === "doing" && (
              <>
                <Button size="sm" variant="secondary" onClick={() => change({ id: t.id, status: "done" })}>
                  ✅ Fatto
                </Button>
                <Button size="sm" variant="secondary" onClick={() => change({ id: t.id, status: "todo" })}>
                  ↩️ Lascia
                </Button>
                {(t.assigneeUsername === null || t.assigneeUsername.toLowerCase() !== me?.username.toLowerCase()) && (
                  <Button size="sm" variant="secondary" onClick={() => change({ id: t.id, status: "doing" })}>
                    🙋 Prendo io
                  </Button>
                )}
              </>
            )}
            {t.status === "done" && (
              <Button size="sm" variant="secondary" onClick={() => change({ id: t.id, status: "todo" })}>
                ↩️ Riapri
              </Button>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-base font-semibold">Priorità</p>
            <PriorityPicker value={t.priority} onChange={(p) => change({ id: t.id, priority: p })} />
          </div>
          {labels.length > 0 && (
            <div>
              <p className="mb-1.5 text-base font-semibold">Etichette</p>
              <LabelPicker labels={labels} value={t.labels.map((l) => l.id)} onChange={(ids) => change({ id: t.id, labelIds: ids })} />
            </div>
          )}
          <p className="text-sm text-muted">
            Aggiunta da {t.createdByName} il {formatDateTime(t.createdAt)}
            {t.doneAt && `, finita il ${formatDateTime(t.doneAt)}`}
          </p>
          <Button size="sm" variant="danger" onClick={del}>
            Elimina
          </Button>
        </div>
      )}
    </article>
  );
}

function LabelsSection({ labels }: { labels: Array<AdminLabel & { open: number }> }) {
  const create = useCreateLabel();
  const remove = useDeleteLabel();
  const toast = useToast();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [error, setError] = useState<string>();
  const [hidden, setHidden] = useState<Set<number>>(new Set());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Scrivi il nome.");
    setError(undefined);
    create.mutate(
      { name: name.trim(), emoji: emoji.trim() || undefined },
      {
        onSuccess: () => {
          setName("");
          setEmoji("");
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  const del = (l: AdminLabel) => {
    const toggle = (hide: boolean) =>
      setHidden((prev) => {
        const next = new Set(prev);
        if (hide) next.add(l.id);
        else next.delete(l.id);
        return next;
      });
    toggle(true);
    toast({
      message: `Eliminata l'etichetta ${l.emoji} ${l.name}`,
      actionLabel: "Annulla",
      onAction: () => toggle(false),
      onExpire: () => remove.mutate(l.id, { onError: () => toggle(false) }),
    });
  };

  return (
    <Section title="Etichette">
      <RowList className="mb-3">
        {labels
          .filter((l) => !hidden.has(l.id))
          .map((l) => (
            <div key={l.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
              <span aria-hidden className="text-[1.375rem]">
                {l.emoji}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{l.name}</span>
                <span className="block text-sm text-muted">{l.open === 1 ? "1 attività aperta" : `${l.open} attività aperte`}</span>
              </span>
              <button type="button" onClick={() => del(l)} className="min-h-11 rounded-full px-3 font-semibold text-bad-ink hover:bg-bad-soft" aria-label={`Elimina l'etichetta ${l.name}`}>
                Elimina
              </button>
            </div>
          ))}
      </RowList>
      <form onSubmit={submit} autoComplete="off" className="rounded-2xl bg-card p-4">
        <p className="mb-1.5 text-base font-semibold">Nuova etichetta</p>
        <div className="flex gap-2">
          <input {...noAutofill} aria-label="Emoji (facoltativa)" value={emoji} onChange={(e) => setEmoji(e.target.value)} placeholder="🏷" maxLength={8} className={cx(inputClass, "w-14! shrink-0 px-2! text-center")} />
          <input {...noAutofill} aria-label="Nome dell'etichetta" value={name} onChange={(e) => setName(e.target.value)} placeholder="es. android" maxLength={24} className={cx(inputClass, "w-auto! min-w-0 flex-1")} />
          <Button type="submit" size="sm" variant="secondary" loading={create.isPending} className="h-12 shrink-0">
            Crea
          </Button>
        </div>
        <p className={cx("mt-1.5 text-sm", error ? "font-semibold text-bad-ink" : "text-muted")}>{error ?? "Una parola sola; l'emoji è facoltativa."}</p>
      </form>
    </Section>
  );
}

/** Le persone del team (ADMIN_USERNAMES e, dalla 2.29.0, chi è stato aggiunto dalla scheda Utenti). */
function TeamSection({ team }: { team: AdminTeamMember[] }) {
  if (!team.length) return null;
  return (
    <Section title="Team">
      <RowList>
        {team.map((m) => (
          <div key={m.username} className="flex min-h-14 items-center gap-3 px-4 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{m.displayName ?? `@${m.username}`}</span>
              <span className="block truncate text-sm text-muted">{m.displayName ? `@${m.username}` : "Non ancora iscritto all'app"}</span>
            </span>
            {m.telegram ? (
              <span className="shrink-0 text-right text-sm">
                <span className="block font-semibold">✈️ @{m.telegram}</span>
                <span className="block text-muted">Telegram collegato</span>
              </span>
            ) : (
              <span className="shrink-0 text-sm text-muted">Telegram non collegato</span>
            )}
          </div>
        ))}
      </RowList>
      <p className="mt-1.5 px-1 text-sm text-muted">Dal gruppo Telegram, chi ha l'account collegato compare col nome dell'app: è la stessa persona in tutti e due.</p>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Utenti
// ---------------------------------------------------------------------------

function UsersTab() {
  const q = useAdminUsers();
  const now = useNow();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const results = useAdminUserSearch(search);
  const term = search.trim().replace(/^@/, "");

  const pick = (username: string) => setSelected(selected === username ? null : username);

  return (
    <>
      <Section>
        <input
          type="search"
          {...noAutofill}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cerca per nome o @username"
          aria-label="Cerca utenti"
          className={inputClass}
        />
        {term.length >= 2 && (
          <div className="mt-2">
            {results.isPending && <Loading />}
            {results.data && results.data.length === 0 && <Card className="p-4 text-base text-muted">Nessun utente trovato.</Card>}
            {results.data && results.data.length > 0 && (
              <UserList users={results.data} selected={selected} onPick={pick} detail={(u) => <AuraNumber value={(u as AdminUserRow & { aura: string }).aura} signed colored />} />
            )}
          </div>
        )}
      </Section>

      <AllUsers selected={selected} onPick={pick} />

      {q.isPending && <Loading />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && (
        <>
          <Section title="I più attivi (7 giorni)">
            {q.data.active.length ? (
              <UserList
                users={q.data.active}
                selected={selected}
                onPick={pick}
                detail={(u) => {
                  const a = q.data.active.find((x) => x.id === u.id)!;
                  return `${a.actions} azioni`;
                }}
                sub={(u) => {
                  const a = q.data.active.find((x) => x.id === u.id)!;
                  return `${a.posts} post · ${a.votes} aura · ${a.comments} commenti`;
                }}
              />
            ) : (
              <Card className="p-4 text-base text-muted">Nessuna attività negli ultimi 7 giorni.</Card>
            )}
          </Section>
          <Section
            title={
              <>
                Senza amici <span className="font-normal text-muted tabular-nums">({q.data.lonely.total})</span>
              </>
            }
          >
            {q.data.lonely.total ? (
              <>
                <p className="mb-2 px-1 text-sm text-muted">
                  {q.data.lonely.pending} con una richiesta di amicizia in sospeso
                  {q.data.lonely.total > q.data.lonely.users.length && `; qui i ${q.data.lonely.users.length} più recenti`}.
                </p>
                <UserList users={q.data.lonely.users} selected={selected} onPick={pick} detail={(u) => timeAgo(u.createdAt, now)} />
              </>
            ) : (
              <Card className="p-4 text-base text-muted">Tutti gli iscritti hanno almeno un amico.</Card>
            )}
          </Section>
        </>
      )}
    </>
  );
}

const SORT_OPTIONS: Array<{ value: AdminUserSort; label: string }> = [
  { value: "recenti", label: "Iscrizione" },
  { value: "accesso", label: "Ultimo accesso" },
  { value: "aura", label: "Aura" },
  { value: "amici", label: "Amici" },
];
const FILTER_OPTIONS: Array<{ value: AdminUserFilter; label: string }> = [
  { value: "tutti", label: "Tutti" },
  { value: "verificati", label: "Verificati" },
  { value: "admin", label: "Admin" },
  { value: "sospesi", label: "Sospesi" },
];
const PAGE = 20;

/** Tutti gli utenti con ordinamento e filtri (dalla 2.33.0); in ogni riga quando si è visto l'ultima volta. */
function AllUsers({ selected, onPick }: { selected: string | null; onPick: (username: string) => void }) {
  const [sort, setSort] = useState<AdminUserSort>("recenti");
  const [filter, setFilter] = useState<AdminUserFilter>("tutti");
  const [limit, setLimit] = useState(PAGE);
  const q = useAdminUserList(sort, filter);
  const now = useNow();
  const chips = <V extends string>(label: string, options: Array<{ value: V; label: string }>, value: V, set: (v: V) => void) => (
    <div role="group" aria-label={label}>
      <p className="mb-1 px-1 text-sm font-semibold text-muted">{label}</p>
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            className={chipClass(value === o.value)}
            onClick={() => {
              set(o.value);
              setLimit(PAGE);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
  const users = q.data?.users ?? [];
  return (
    <Section title={<>Utenti {q.data && <span className="font-normal text-muted tabular-nums">({q.data.total})</span>}</>}>
      <div className="mb-3 space-y-2">
        {chips("Ordina per", SORT_OPTIONS, sort, setSort)}
        {chips("Mostra", FILTER_OPTIONS, filter, setFilter)}
      </div>
      {q.isPending && <Loading />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && !users.length && <Card className="p-4 text-base text-muted">Nessun utente.</Card>}
      {users.length > 0 && (
        <UserList
          users={users.slice(0, limit)}
          selected={selected}
          onPick={onPick}
          sub={(u) => (
            <>
              {u.lastSeenAt ? `visto ${timeAgo(u.lastSeenAt, now)}` : "mai visto"}
              {u.admin && " · 🛡️ admin"}
              {u.suspended && <span className="font-semibold text-bad-ink"> · sospeso</span>}
            </>
          )}
          detail={(u) =>
            sort === "aura" ? (
              <AuraNumber value={u.aura} signed colored />
            ) : sort === "amici" ? (
              u.friends === 1 ? (
                "1 amico"
              ) : (
                `${u.friends} amici`
              )
            ) : sort === "accesso" ? (
              u.lastSeenAt ? (
                timeAgo(u.lastSeenAt, now)
              ) : (
                "mai"
              )
            ) : (
              timeAgo(u.createdAt, now)
            )
          }
        />
      )}
      {users.length > limit && (
        <Button variant="ghost" size="sm" className="mt-1 w-full" onClick={() => setLimit(limit + PAGE * 2)}>
          Mostra altri ({users.length - limit})
        </Button>
      )}
    </Section>
  );
}

function UserList<T extends AdminUserRow>({
  users,
  selected,
  onPick,
  detail,
  sub,
}: {
  users: T[];
  selected: string | null;
  onPick: (username: string) => void;
  detail?: (u: T) => ReactNode;
  sub?: (u: T) => ReactNode;
}) {
  return (
    <RowList>
      {users.map((u) => (
        <div key={u.id}>
          <button
            type="button"
            onClick={() => onPick(u.username)}
            aria-expanded={selected === u.username}
            className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-base transition-colors hover:bg-fill/60 active:bg-fill"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold break-words">
                <UserName user={u} />
              </span>
              <span className="block text-sm text-muted">
                @{u.username}
                {sub && <> · {sub(u)}</>}
              </span>
            </span>
            {detail && <span className="shrink-0 text-sm text-muted tabular-nums">{detail(u)}</span>}
          </button>
          {selected === u.username && <UserDetail username={u.username} />}
        </div>
      ))}
    </RowList>
  );
}

/** Data e ora con, accanto, quanto tempo fa (dalla 2.32.1). */
function When({ ts, now }: { ts: number; now: number }) {
  return (
    <>
      {timeAgo(ts, now)}
      <span className="block text-sm font-normal text-muted">{formatDateTime(ts)}</span>
    </>
  );
}

function UserDetail({ username }: { username: string }) {
  const q = useAdminUser(username);
  const now = useNow();
  if (q.isPending) return <Loading />;
  if (q.isError)
    return (
      <div className="px-4 pb-3">
        <ErrorBox error={q.error} />
      </div>
    );
  const u = q.data;
  const facts: Array<[string, ReactNode]> = [
    ["Aura", <AuraNumber key="a" value={u.aura} signed colored full />],
    ["Iscrizione", <When key="c" ts={u.createdAt} now={now} />],
    ["Ultimo accesso", u.lastLoginAt ? <When key="s" ts={u.lastLoginAt} now={now} /> : "mai"],
    ["Ultimo login", u.lastSignInAt ? <When key="l" ts={u.lastSignInAt} now={now} /> : "nessuna sessione attiva"],
    ["Amici", u.friends],
    ["Post su questa persona", u.postsAbout],
    ["Scritti su altri", u.postsWritten],
    ["Aura data", `${u.auraGiven} volte`],
    ["Notifiche push", u.pushDevices ? `sì (${u.pushDevices})` : "no"],
  ];
  return (
    <div className="bg-fill/50">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 px-4 py-3 text-base">
        {facts.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <UserFlags user={u} />
      <UserModeration user={u} />
    </div>
  );
}

/** Badge «verificato» e accesso alla dashboard (dalla 2.29.0). */
function UserFlags({ user }: { user: AdminUserInfo }) {
  const me = useMe().data;
  const setFlag = useSetUserFlag();
  const toast = useToast();
  const isMe = me?.username.toLowerCase() === user.username.toLowerCase();
  const change = (flag: "verified" | "admin", value: boolean) => {
    if (flag === "admin" && value && !confirm(`Dare a ${user.displayName} l'accesso alla dashboard admin? Vedrà statistiche, segnalazioni e bacheca, e potrà aggiungere altri admin.`)) return;
    setFlag.mutate(
      { username: user.username, flag, value },
      {
        onSuccess: () =>
          toast({
            message:
              flag === "verified"
                ? value
                  ? `${user.displayName} ora è verificato.`
                  : `Badge tolto a ${user.displayName}.`
                : value
                  ? `${user.displayName} ora è admin.`
                  : `${user.displayName} non è più admin.`,
          }),
        onError: (e) => toast({ message: e.message }),
      },
    );
  };
  const adminHint =
    user.admin === "fixed"
      ? "Admin fisso (ADMIN_USERNAMES): si toglie solo da wrangler.jsonc."
      : isMe
        ? "Non puoi toglierti da solo."
        : "Entra nella dashboard. Nel profilo ha il badge «Team».";
  return (
    <div className="border-t border-line">
      <Toggle
        label="Verificato"
        hint="Spunta viola accanto al nome, ovunque nell'app."
        checked={user.verified}
        disabled={setFlag.isPending}
        onChange={(v) => change("verified", v)}
      />
      <Toggle
        label="Admin"
        hint={adminHint}
        checked={user.admin !== null}
        disabled={setFlag.isPending || user.admin === "fixed" || (isMe && user.admin !== null)}
        onChange={(v) => change("admin", v)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Moderazione sulla persona (dalla 2.33.0): blocchi, segnalazioni, sospensione, eliminazione
// ---------------------------------------------------------------------------

const REPORT_STATUS: Record<AdminUserReport["status"], string> = {
  open: "da controllare",
  removed: "tolta",
  dismissed: "ignorata",
};

function ReportLines({ reports, who }: { reports: AdminUserReport[]; who: string }) {
  const now = useNow();
  return (
    <ul className="space-y-2">
      {reports.map((r) => (
        <li key={r.id} className="text-base">
          <p>
            <span className="font-semibold">{KIND_LABEL[r.kind]}</span> · {r.reasonLabel}{" "}
            <span className={cx("text-sm", r.status === "open" ? "font-semibold text-warn-ink" : "text-muted")}>({REPORT_STATUS[r.status]})</span>
          </p>
          {r.snapshot && <p className="text-sm break-words text-muted">«{r.snapshot}»</p>}
          <p className="text-sm text-muted">
            {who} {r.other ? `@${r.other.username}` : "account eliminato"} · {timeAgo(r.createdAt, now)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function ModBlock({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <details className="group border-t border-line">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2 text-base">
        <span className="flex-1 font-semibold">{title}</span>
        <span className="text-muted tabular-nums">{count}</span>
        <span aria-hidden className="text-muted transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <div className="px-4 pb-3">{count ? children : <p className="text-base text-muted">Nessuno.</p>}</div>
    </details>
  );
}

function UserModeration({ user }: { user: AdminUserInfo }) {
  const q = useAdminModeration(user.username);
  const me = useMe().data;
  const suspend = useSuspendUser();
  const remove = useDeleteUser();
  const toast = useToast();
  const now = useNow();
  const [deleting, setDeleting] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [error, setError] = useState<string | undefined>();
  if (q.isPending) return <Loading />;
  if (q.isError)
    return (
      <div className="px-4 pb-3">
        <ErrorBox error={q.error} />
      </div>
    );
  const m = q.data;
  const isMe = me?.username.toLowerCase() === user.username.toLowerCase();
  const locked = isMe ? "È il tuo account." : user.admin !== null ? "È un admin: togli prima l'accesso alla dashboard." : null;

  const toggleSuspend = () => {
    if (m.suspendedAt) {
      suspend.mutate(
        { username: user.username, value: false },
        {
          onSuccess: () => toast({ message: `${user.displayName} può di nuovo entrare.` }),
          onError: (e) => toast({ message: e.message }),
        },
      );
      return;
    }
    const reason = prompt(
      `Sospendere ${user.displayName}? Esce subito da app e sito e non può più entrare finché non lo riattivi. Post e aura restano.\n\nMotivo (facoltativo, lo vede solo il team):`,
    );
    if (reason === null) return;
    suspend.mutate(
      {
        username: user.username,
        value: true,
        reason: reason.trim() || undefined,
      },
      {
        onSuccess: () => toast({ message: `${user.displayName} è sospeso.` }),
        onError: (e) => toast({ message: e.message }),
      },
    );
  };

  const doDelete = (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    remove.mutate(
      { username: user.username, confirm: confirmName },
      {
        onSuccess: () => toast({ message: `Account di ${user.displayName} eliminato.` }),
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <div className="border-t border-line">
      {m.suspendedAt && (
        <div className="px-4 pt-3">
          <Notice tone="warn" icon={<span aria-hidden>⏸️</span>}>
            <span className="font-semibold">Sospeso</span> {timeAgo(m.suspendedAt, now)}
            {m.suspendedBy && ` da ${m.suspendedBy}`}
            {m.suspendedReason && <span className="block text-sm">Motivo: {m.suspendedReason}</span>}
          </Notice>
        </div>
      )}
      <ModBlock title="Segnalazioni ricevute" count={m.reportsReceived.length}>
        <ReportLines reports={m.reportsReceived} who="da" />
      </ModBlock>
      <ModBlock title="Segnalazioni fatte" count={m.reportsMade.length}>
        <ReportLines reports={m.reportsMade} who="su" />
      </ModBlock>
      <ModBlock title="Persone che ha bloccato" count={m.blocked.length}>
        <ul className="space-y-1 text-base">
          {m.blocked.map((b) => (
            <li key={b.username}>
              {b.displayName}{" "}
              <span className="text-sm text-muted">
                @{b.username} · {timeAgo(b.at, now)}
              </span>
            </li>
          ))}
        </ul>
      </ModBlock>
      <ModBlock title="Bloccato da" count={m.blockedBy.length}>
        <ul className="space-y-1 text-base">
          {m.blockedBy.map((b) => (
            <li key={b.username}>
              {b.displayName}{" "}
              <span className="text-sm text-muted">
                @{b.username} · {timeAgo(b.at, now)}
              </span>
            </li>
          ))}
        </ul>
      </ModBlock>
      <ModBlock title="Azioni del team" count={m.actions.length}>
        <div className="-mx-4">
          {m.actions.map((a) => (
            <ActionRow key={a.id} a={a} now={now} />
          ))}
        </div>
      </ModBlock>

      <div className="space-y-2 border-t border-line px-4 py-3">
        {locked && !m.suspendedAt ? (
          <p className="text-sm text-muted">{locked} Non si può sospendere né eliminare.</p>
        ) : (
          <>
            <Button variant="secondary" size="sm" className="w-full" loading={suspend.isPending} onClick={toggleSuspend}>
              {m.suspendedAt ? "▶️ Riattiva l'account" : "⏸️ Sospendi l'account"}
            </Button>
            {!locked &&
              (deleting ? (
                <form onSubmit={doDelete} className="space-y-2 rounded-2xl bg-bad-soft/60 p-3">
                  <p className="text-base">
                    Si cancellano per sempre i suoi post, i post su di lui, l'aura che ha dato, foto, commenti e amicizie.{" "}
                    <span className="font-semibold">Non si torna indietro.</span>
                  </p>
                  <Field
                    label={`Per confermare scrivi ${user.username}`}
                    value={confirmName}
                    onChange={(e) => setConfirmName(e.target.value)}
                    error={error}
                    autoCapitalize="none"
                  />
                  <div className="flex gap-2">
                    <Button type="button" variant="secondary" size="sm" className="flex-1" onClick={() => setDeleting(false)}>
                      Annulla
                    </Button>
                    <Button
                      type="submit"
                      variant="danger"
                      size="sm"
                      className="flex-1"
                      loading={remove.isPending}
                      disabled={confirmName.trim().replace(/^@/, "").toLowerCase() !== user.username.toLowerCase()}
                    >
                      Elimina per sempre
                    </Button>
                  </div>
                </form>
              ) : (
                <Button variant="danger" size="sm" className="w-full" onClick={() => setDeleting(true)}>
                  🗑️ Elimina l'account
                </Button>
              ))}
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Classifica e post
// ---------------------------------------------------------------------------

function CommunityTab() {
  const q = useAdminCommunity();
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => void q.refetch()} />;
  const { top, bottom, posts } = q.data;
  if (!top.length) return <EmptyState emoji="🌱" title="Ancora nessun utente" />;

  const row = (u: (typeof top)[number]) => (
    <div key={u.id} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
      <span className="w-7 shrink-0 text-center font-extrabold text-muted tabular-nums">{u.rank}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">
                <UserName user={u} />
              </span>
        <span className="block text-sm text-muted">@{u.username}</span>
      </span>
      <AuraNumber value={u.aura} signed colored className="shrink-0 font-bold" />
    </div>
  );

  return (
    <>
      <Section title="Classifica generale">
        <RowList>
          {top.map(row)}
          {bottom.length > 0 && <p className="px-4 py-1 text-center text-muted">…</p>}
          {bottom.map(row)}
        </RowList>
      </Section>
      <Section title="Ultimi post">
        {posts.length ? (
          <RowList>
            {posts.map((p) => (
              <div key={p.id} className="px-4 py-3">
                <p className="text-sm text-muted">
                  {timeAgo(p.createdAt)} · @{p.author}
                  {p.author === p.target && !p.others ? " su di sé" : ` su @${p.target}${p.others ? ` e altri ${p.others}` : ""}`}
                  {p.hasMedia && " · 📷"} · {p.votes} aura
                </p>
                {p.body && <p className="mt-0.5 text-base break-words">{p.body}</p>}
              </div>
            ))}
          </RowList>
        ) : (
          <Card className="p-4 text-base text-muted">Ancora nessun post in questa stagione.</Card>
        )}
      </Section>
    </>
  );
}
