import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { TASK_TITLE_MAX } from "../../shared/schemas";
import type { AdminLabel, AdminReport, AdminTask, AdminTeamMember, AdminTaskStatus, AdminUserInfo, AdminUserRow, AdminWeekDay } from "../../shared/types";
import {
  useAdminAccess,
  useAdminBoard,
  useAdminCommunity,
  useAdminOverview,
  useAdminUser,
  useAdminUserSearch,
  useAdminUsers,
  useCreateLabel,
  useCreateTask,
  useDeleteLabel,
  useDeleteTask,
  useSetUserFlag,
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

const dateTime = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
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
            <p className="text-sm text-white/75">Attivi oggi</p>
            <p className="text-2xl font-extrabold tabular-nums">{s.active24h}</p>
          </div>
          <div className="rounded-2xl bg-white/10 px-3 py-2.5">
            <p className="text-sm text-white/75">Attivi in 7 giorni</p>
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
          {open ? "Quando qualcuno segnala un post, un commento o una persona arriva qui e su Telegram." : undefined}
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
  const removeWhat = r.kind === "user" ? null : REMOVE_WHAT[r.kind];
  const link = r.kind === "user" ? (r.targetUser ? `/u/${r.targetUser.id}` : null) : r.postId && (r.exists || r.kind === "vote") ? `/p/${r.postId}` : null;

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-bad-soft px-2.5 py-0.5 font-bold text-bad-ink">{KIND_LABEL[r.kind]}</span>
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
      {!r.exists && r.kind !== "user" && <p className="text-sm text-muted">{r.kind === "vote" ? "Quest'aura non c'è più: è stata tolta o cambiata." : "Il contenuto non c'è più."}</p>}
      {r.note && (
        <p className="text-base">
          <span className="text-muted">Nota: </span>
          {r.note}
        </p>
      )}
      <p className="text-sm text-muted">
        Segnalato da {r.reporter ? `@${r.reporter.username}` : "un account eliminato"}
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

      {q.isPending && <Loading />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && (
        <>
          <Section title="Ultimi iscritti">
            <UserList users={q.data.recent} selected={selected} onPick={pick} detail={(u) => timeAgo(u.createdAt)} />
          </Section>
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
                <UserList users={q.data.lonely.users} selected={selected} onPick={pick} detail={(u) => timeAgo(u.createdAt)} />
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

function UserList({
  users,
  selected,
  onPick,
  detail,
  sub,
}: {
  users: AdminUserRow[];
  selected: string | null;
  onPick: (username: string) => void;
  detail?: (u: AdminUserRow) => ReactNode;
  sub?: (u: AdminUserRow) => ReactNode;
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

function UserDetail({ username }: { username: string }) {
  const q = useAdminUser(username);
  if (q.isPending) return <Loading />;
  if (q.isError) return <div className="px-4 pb-3"><ErrorBox error={q.error} /></div>;
  const u = q.data;
  const facts: Array<[string, ReactNode]> = [
    ["Aura", <AuraNumber key="a" value={u.aura} signed colored full />],
    ["Iscritto il", formatDateTime(u.createdAt)],
    ["Ultimo accesso", u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "nessuna sessione attiva"],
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
