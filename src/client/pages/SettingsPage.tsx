import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { NOTIFY_TYPES, type UserSettings } from "../../shared/schemas";
import type { NotificationType } from "../../shared/types";
import { post } from "../api/client";
import { useSaveSettings, useSettings } from "../api/settings";
import { CHANGELOG } from "../changelog";
import { Card, ErrorBox, Spinner, TopBar, cx } from "../components/ui";
import { setPrefs, usePrefs } from "../lib/prefs";
import { usePushState } from "../lib/usePushState";
import { isStandalone } from "../pwa";

const TABS = [
  { id: "generali", label: "Generali" },
  { id: "notifiche", label: "Notifiche" },
  { id: "info", label: "Info" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab: TabId = TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as TabId) : "generali";

  return (
    <>
      <TopBar title="Impostazioni" back="/profilo" />
      <main className="px-safe space-y-4 py-3">
        <div role="tablist" aria-label="Sezioni delle impostazioni" className="grid grid-cols-3 gap-1 rounded-2xl bg-ink-900 p-1 ring-1 ring-white/5">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setParams({ tab: t.id }, { replace: true })}
              className={cx("min-h-10 rounded-xl text-sm font-bold transition", tab === t.id ? "bg-ink-700 text-white" : "text-ink-400")}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel">
          {tab === "generali" && <GeneralTab />}
          {tab === "notifiche" && <NotificationsTab />}
          {tab === "info" && <InfoTab />}
        </div>
      </main>
    </>
  );
}

function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cx("flex cursor-pointer items-center gap-3 px-4 py-3.5", disabled && "cursor-not-allowed opacity-50")}>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-ink-400">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className="relative h-7 w-12 shrink-0 rounded-full bg-ink-700 transition peer-checked:bg-aura-500 peer-focus-visible:outline-2 peer-focus-visible:outline-aura-400 after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5"
      />
    </label>
  );
}

function GeneralTab() {
  const prefs = usePrefs();
  return (
    <div className="space-y-3">
      <Card className="divide-y divide-white/5">
        <Toggle
          label="Numeri per esteso"
          hint="Mostra 2.500.000.000 invece di 2,5 Mld. Toccando un numero passi comunque all'altro formato."
          checked={prefs.fullNumbers}
          onChange={(v) => setPrefs({ fullNumbers: v })}
        />
        <Toggle label="Riduci animazioni" hint="Meno movimento: niente conteggi animati ed effetti." checked={prefs.reduceMotion} onChange={(v) => setPrefs({ reduceMotion: v })} />
      </Card>
      <p className="px-1 text-xs text-ink-400">Queste preferenze valgono solo su questo dispositivo.</p>
    </div>
  );
}

const TYPE_LABELS: Record<NotificationType, { label: string; hint: string }> = {
  post_about_you: { label: "Post su di te", hint: "Quando qualcuno pubblica un post che ti riguarda." },
  vote_needed: { label: "Nuove votazioni", hint: "Quando si apre una votazione a cui puoi partecipare." },
  vote_closed: { label: "Risultati", hint: "Quando si chiude una votazione su di te o proposta da te." },
};

function NotificationsTab() {
  const push = usePushState();
  const settings = useSettings();
  const save = useSaveSettings();
  const test = useMutation({ mutationFn: () => post("/push/test") });

  const statusText: Record<string, ReactNode> = {
    "needs-install": (
      <>
        Su iPhone le notifiche push arrivano solo dall'app sulla schermata Home: in Safari tocca <b>Condividi</b> → <b>«Aggiungi alla schermata Home»</b>, poi apri
        AuraTracker dall'icona e torna qui.
      </>
    ),
    unsupported: "Questo browser non supporta le notifiche push.",
    "no-sw": isStandalone() ? "Riapri l'app per completare l'installazione, poi riprova." : "Le notifiche push funzionano nella versione pubblicata dell'app.",
    denied: "Hai bloccato le notifiche per AuraTracker. Riattivale dalle impostazioni del telefono (o del browser), poi torna qui.",
    off: "Ricevi un avviso anche ad app chiusa quando si parla della tua aura.",
    on: "Attive su questo dispositivo.",
  };

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <span className="text-2xl">🔔</span>
          <div className="min-w-0 flex-1">
            <p className="font-bold">Notifiche push</p>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-300">{push.state ? statusText[push.state] : <Spinner className="text-aura-400" />}</p>
          </div>
        </div>
        {push.state === "off" && (
          <button onClick={() => void push.enable()} disabled={push.busy} className="mt-4 min-h-11 w-full rounded-2xl bg-aura-500 font-bold text-white active:scale-[0.98] disabled:opacity-60">
            {push.busy ? "Attivazione…" : "Attiva le notifiche"}
          </button>
        )}
        {push.state === "on" && (
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => test.mutate()}
              disabled={test.isPending}
              className="min-h-11 flex-1 rounded-2xl bg-ink-800 text-sm font-bold ring-1 ring-ink-700 active:scale-[0.98] disabled:opacity-60"
            >
              {test.isPending ? "Invio…" : test.isSuccess ? "Inviata ✓" : "Invia una prova"}
            </button>
            <button onClick={() => void push.disable()} disabled={push.busy} className="min-h-11 rounded-2xl px-4 text-sm font-bold text-minus active:scale-[0.98]">
              Disattiva
            </button>
          </div>
        )}
        {push.error && push.state !== "denied" && <p className="mt-3 text-sm text-minus">{push.error}</p>}
        {test.error && (
          <div className="mt-3">
            <ErrorBox error={test.error} />
          </div>
        )}
      </Card>

      <h2 className="px-1 pt-2 text-sm font-bold text-ink-300">Quali notifiche push ricevere</h2>
      {settings.isPending && <Spinner className="text-aura-400" />}
      {settings.isError && <ErrorBox error={settings.error} onRetry={() => void settings.refetch()} />}
      {settings.data && (
        <Card className="divide-y divide-white/5">
          {NOTIFY_TYPES.map((t) => (
            <Toggle
              key={t}
              label={TYPE_LABELS[t].label}
              hint={TYPE_LABELS[t].hint}
              checked={settings.data.push[t]}
              onChange={(v) => {
                const next: UserSettings = { ...settings.data, push: { ...settings.data.push, [t]: v } };
                save.mutate(next);
              }}
            />
          ))}
        </Card>
      )}
      {save.error && <ErrorBox error={save.error} />}
      <p className="px-1 text-xs text-ink-400">Valgono su tutti i tuoi dispositivi. Nell'app, nella sezione Notifiche, trovi comunque tutto.</p>
    </div>
  );
}

function InfoTab() {
  const built = new Date(__BUILD_TIME__);
  return (
    <div className="space-y-3">
      <Card className="flex items-center gap-4 p-4">
        <img src="/icons/icon-192.png" alt="" className="size-14 rounded-2xl" />
        <div className="min-w-0">
          <p className="text-lg font-black">AuraTracker</p>
          <p className="text-sm text-ink-300">
            Versione <b className="tabular-nums">{__APP_VERSION__}</b>
          </p>
          <p className="text-xs text-ink-400">
            Build {__APP_COMMIT__} · {built.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
      </Card>

      <h2 className="px-1 pt-2 text-sm font-bold text-ink-300">Novità</h2>
      {CHANGELOG.map((rel, i) => (
        <Card key={rel.version} className="p-4">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <p className="font-black">
              {rel.version} {i === 0 && <span className="ml-1 rounded-full bg-gold-400 px-2 py-0.5 text-[10px] font-black text-ink-950 align-middle">ATTUALE</span>}
            </p>
            <p className="text-xs text-ink-400">{new Date(rel.date).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" })}</p>
          </div>
          <ul className="space-y-1.5 text-sm leading-relaxed text-ink-300">
            {rel.items.map((it) => (
              <li key={it}>{it}</li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
