import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { NOTIFY_TYPES, type UserSettings } from "../../shared/schemas";
import { post } from "../../common/http";
import { useSaveSettings, useSettings } from "../../common/settings";
import { CHANGELOG } from "../changelog";
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, RefreshIcon } from "../components/icons";
import { Wordmark } from "../components/Wordmark";
import { applyUpdate, fetchLatest, isOutdated, type LatestVersion } from "../lib/update";
import { useIsAdmin } from "../../common/admin";
import { useLogout } from "../api/auth";
import { Avatar } from "../components/Avatar";
import { UserName } from "../components/Badges";
import { Button, ErrorBox, Page, RowButton, RowLink, RowList, Section, Segmented, Spinner, Toggle, TopBar } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { openTutorial } from "../../common/tutorial";
import { setPrefs, systemNoGlass, usePrefs, type TextSize, type Theme } from "../lib/prefs";
import { usePushState } from "../lib/usePushState";
import { useViewportInfo } from "../lib/viewport";
import { isStandalone } from "../pwa";

/**
 * /impostazioni (dalla 2.31.0): un solo elenco a gruppi, come Instagram. Le preferenze più lunghe hanno una pagina
 * loro (/impostazioni/aspetto, /notifiche, /info); foto, nome, descrizione e username stanno in «Modifica profilo».
 * I vecchi indirizzi con ?tab= portano alla sottopagina giusta.
 */
const OLD_TABS: Record<string, string> = { generali: "aspetto", notifiche: "notifiche", info: "info" };

export function SettingsPage() {
  const me = useCurrentUser();
  const [params] = useSearchParams();
  const logout = useLogout();
  const navigate = useNavigate();
  // Solo gli admin vedono la voce; per gli altri la richiesta risponde 404 e non compare nulla.
  const isAdmin = useIsAdmin();
  const oldTab = OLD_TABS[params.get("tab") ?? ""];
  if (oldTab) return <Navigate to={`/impostazioni/${oldTab}`} replace />;

  return (
    <>
      <TopBar title="Impostazioni" back="/profilo" />
      <Page>
        {/* la tua scheda in cima: porta a «Modifica profilo» */}
        <Link to="/profilo/modifica" className="mb-6 flex min-h-20 items-center gap-4 rounded-2xl bg-card p-4 transition-colors hover:bg-fill/60 active:bg-fill">
          <Avatar user={me} size={56} />
          <div className="min-w-0 flex-1">
            <p className="text-[1.125rem] leading-tight font-bold break-words">
              <UserName user={me} />
            </p>
            <p className="text-base text-muted">Modifica profilo</p>
          </div>
          <ChevronRightIcon className="size-5 shrink-0 text-muted" />
        </Link>

        <Section title="Preferenze">
          <RowList>
            <RowLink to="/impostazioni/aspetto" icon="🎨" title="Aspetto" detail="Tema, testo, effetto vetro, numeri" />
            <RowLink to="/impostazioni/notifiche" icon="🔔" title="Notifiche" />
          </RowList>
        </Section>

        <Section title="Privacy e sicurezza">
          <RowList>
            <RowLink to="/impostazioni/email" icon="✉️" title="Email" detail="Per rientrare se dimentichi la password" />
            <RowLink to="/impostazioni/password" icon="🔑" title="Cambia password" />
            <RowLink to="/profilo/archiviati" icon="🗂️" title="Post archiviati" detail="Li vedi solo tu" />
            <RowLink to="/profilo/bloccati" icon="🚫" title="Persone bloccate" />
          </RowList>
        </Section>

        <Section title="Aiuto">
          <RowList>
            <RowButton onClick={openTutorial} icon="🧭" title="Come funziona" detail="Rivedi il tutorial" />
            <RowLink to="/supporto" icon="🛟" title="Supporto" detail="Aiuto e contatti" />
            <RowLink to="/termini" icon="📜" title="Termini d'uso" detail="Le regole, segnalare e bloccare" />
            <RowLink to="/privacy" icon="🔒" title="Privacy" detail="Quali dati usiamo e perché" />
          </RowList>
        </Section>

        <Section title="Info">
          <RowList>
            <RowLink to="/impostazioni/info" icon="ℹ️" title="Versione e novità" value={__APP_VERSION__} />
            {isAdmin && <RowLink to="/admin" icon="🛠️" title="Dashboard admin" detail="Statistiche, salute e bacheca del team" />}
          </RowList>
        </Section>

        <Section>
          <RowList>
            <RowButton onClick={() => logout.mutate()} disabled={logout.isPending} danger icon="🚪" title={logout.isPending ? "Uscita…" : "Esci"} />
            <RowButton onClick={() => navigate("/profilo/elimina")} danger icon="🗑️" title="Elimina account" />
          </RowList>
        </Section>
      </Page>
    </>
  );
}

/** /impostazioni/aspetto */
export function AppearanceSettingsPage() {
  return (
    <>
      <TopBar title="Aspetto" back="/impostazioni" />
      <Page>
        <GeneralTab />
      </Page>
    </>
  );
}

/** /impostazioni/notifiche */
export function NotificationSettingsPage() {
  return (
    <>
      <TopBar title="Notifiche" back="/impostazioni" />
      <Page>
        <NotificationsTab />
      </Page>
    </>
  );
}

/** /impostazioni/info */
export function InfoSettingsPage() {
  return (
    <>
      <TopBar title="Versione e novità" back="/impostazioni" />
      <Page>
        <InfoTab />
      </Page>
    </>
  );
}

function GeneralTab() {
  const prefs = usePrefs();
  const noGlass = systemNoGlass();
  return (
    <>
      <Section title="Aspetto">
        <div className="space-y-5 rounded-2xl bg-card p-4">
          <div>
            <p className="mb-2 font-semibold">Tema</p>
            <Segmented
              label="Tema"
              value={prefs.theme}
              onChange={(theme: Theme) => setPrefs({ theme })}
              options={[
                { value: "auto", label: "Automatico" },
                { value: "chiaro", label: "Chiaro" },
                { value: "scuro", label: "Scuro" },
              ]}
            />
          </div>
          <div>
            <p className="mb-2 font-semibold">Grandezza del testo</p>
            <Segmented
              label="Grandezza del testo"
              value={prefs.textSize}
              onChange={(textSize: TextSize) => setPrefs({ textSize })}
              options={[
                { value: 87.5, label: <span className="text-[0.85em]">A</span> },
                { value: 100, label: "A" },
                { value: 112.5, label: <span className="text-[1.15em]">A</span> },
                { value: 125, label: <span className="text-[1.3em]">A</span> },
              ]}
            />
          </div>
        </div>
        <RowList className="mt-3">
          <Toggle
            label="Effetto vetro"
            hint={noGlass ? "Spento perché il telefono chiede meno trasparenza o più contrasto." : "Barre e pulsanti trasparenti. Se il telefono rallenta, spegnilo."}
            checked={prefs.glass && !noGlass}
            disabled={noGlass}
            onChange={(glass) => setPrefs({ glass })}
          />
        </RowList>
      </Section>

      <Section title="Preferenze">
        <RowList>
          <Toggle
            label="Numeri per esteso"
            hint="2.500.000.000 invece di 2,5 Mld. Toccando un numero vedi l'altro formato."
            checked={prefs.fullNumbers}
            onChange={(v) => setPrefs({ fullNumbers: v })}
          />
          <Toggle label="Riduci animazioni" hint="Niente conteggi animati né movimenti." checked={prefs.reduceMotion} onChange={(v) => setPrefs({ reduceMotion: v })} />
        </RowList>
        <p className="mt-2 px-1 text-sm text-muted">Queste scelte valgono solo su questo dispositivo.</p>
      </Section>
    </>
  );
}

const TYPE_LABELS: Record<(typeof NOTIFY_TYPES)[number], { label: string; hint: string }> = {
  post_about_you: { label: "Post su di te", hint: "Quando qualcuno pubblica un post che ti riguarda." },
  vote_needed: { label: "Post sui tuoi amici", hint: "Quando qualcuno scrive un post su un tuo amico e puoi dargli aura." },
  vote_closed: { label: "Risultati", hint: "" },
  friends: { label: "Amicizie", hint: "Quando qualcuno ti chiede l'amicizia o accetta la tua richiesta." },
  mentions: { label: "Menzioni", hint: "Quando qualcuno ti cita con @ in un commento." },
  comment_likes: { label: "Mi piace ai commenti", hint: "Quando a qualcuno piace un tuo commento." },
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
    <>
      <Section title="Su questo dispositivo">
        <div className="rounded-2xl bg-card p-4">
          <div className="flex items-start gap-3">
            <span className="grid size-8 shrink-0 place-items-center text-[1.375rem]">🔔</span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Notifiche push</p>
              <div className="mt-0.5 text-base leading-snug text-muted">{push.state ? statusText[push.state] : <Spinner className="text-brand-ink" />}</div>
            </div>
          </div>
          {push.state === "off" && (
            <Button className="mt-4 w-full" loading={push.busy} onClick={() => void push.enable()}>
              Attiva le notifiche
            </Button>
          )}
          {push.state === "on" && (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => void push.disable()} loading={push.busy}>
                Disattiva
              </Button>
              <Button variant="dark" onClick={() => test.mutate()} loading={test.isPending}>
                {test.isSuccess ? "Inviata ✓" : "Prova"}
              </Button>
            </div>
          )}
          {push.error && push.state !== "denied" && (
            <div className="mt-3">
              <ErrorBox error={new Error(push.error)} />
            </div>
          )}
          {test.error && (
            <div className="mt-3">
              <ErrorBox error={test.error} />
            </div>
          )}
        </div>
      </Section>

      <Section title="Cosa ricevere">
        {settings.isPending && <Spinner className="text-brand-ink" />}
        {settings.isError && <ErrorBox error={settings.error} onRetry={() => void settings.refetch()} />}
        {settings.data && (
          <RowList>
            {/* «vote_closed» serviva per le vecchie votazioni: non si mostra più */}
            {NOTIFY_TYPES.filter((t) => t !== "vote_closed").map((t) => (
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
          </RowList>
        )}
        {save.error && (
          <div className="mt-2">
            <ErrorBox error={save.error} />
          </div>
        )}
        <p className="mt-2 px-1 text-sm text-muted">Vale su tutti i tuoi dispositivi. Nella sezione Notifiche dell'app trovi comunque tutto.</p>
      </Section>
    </>
  );
}

function UpdateSection() {
  const [state, setState] = useState<"idle" | "checking" | "latest" | "updating" | "error">("idle");
  const [latest, setLatest] = useState<LatestVersion | null>(null);
  const qc = useQueryClient();

  async function check() {
    setState("checking");
    try {
      const l = await fetchLatest();
      setLatest(l);
      qc.setQueryData(["version"], l);
      if (isOutdated(l)) {
        setState("updating");
        await applyUpdate();
      } else setState("latest");
    } catch {
      setState("error");
    }
  }

  return (
    <Section title="Aggiornamenti">
      <div className="space-y-3 rounded-2xl bg-card p-4">
        <p className="text-base text-muted">
          {state === "latest" && (
            <>
              <CheckIcon className="mr-1 inline size-5 -translate-y-0.5 text-good-ink" />
              Hai già l'ultima versione{latest ? ` (${latest.version})` : ""}.
            </>
          )}
          {state === "updating" && `Scarico la versione ${latest?.version ?? "nuova"} e riavvio l'app…`}
          {state === "error" && "Non riesco a controllare: verifica la connessione e riprova."}
          {(state === "idle" || state === "checking") && "Se l'app sembra vecchia o qualcosa non va, controlla qui: si aggiorna all'ultima versione e si riavvia."}
        </p>
        <Button className="w-full" loading={state === "checking" || state === "updating"} onClick={() => void check()}>
          <RefreshIcon className="size-5" /> Cerca aggiornamenti
        </Button>
        {state === "latest" && (
          <button className="min-h-11 w-full rounded-full text-[0.9375rem] font-semibold text-brand-ink active:bg-fill" onClick={() => void applyUpdate()}>
            Ricarica comunque l'app
          </button>
        )}
      </div>
    </Section>
  );
}

function InfoTab() {
  const built = new Date(__BUILD_TIME__);
  return (
    <>
      <section className="mb-6 flex flex-col items-center rounded-2xl bg-card px-4 py-6 text-center">
        <img src="/icons/icon-192.png" alt="" className="size-16 rounded-[1.1rem]" />
        <p className="mt-3">
          <Wordmark className="text-2xl" />
        </p>
        <p className="mt-1 text-sm text-muted tabular-nums">
          Versione {__APP_VERSION__} · build {__APP_COMMIT__} · {built.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })}
        </p>
      </section>

      <UpdateSection />
      <ScreenInfo />

      {CHANGELOG.map((rel, i) => (
        <Section
          key={rel.version}
          title={
            <>
              Versione {rel.version}
              {i === 0 && <span className="ml-2 rounded-full bg-brand px-2 py-0.5 align-middle text-sm font-semibold text-white">attuale</span>}
            </>
          }
          action={<span className="text-sm text-muted">{new Date(rel.date).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" })}</span>}
        >
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
            {rel.items.map((it) => (
              <li key={it} className="px-4 py-3 text-base leading-snug">
                {it}
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </>
  );
}

/** Misure dello schermo, aperte a richiesta: servono a capire i problemi di impaginazione su iPhone. */
function ScreenInfo() {
  const v = useViewportInfo();
  const rows: Array<[string, string]> = [
    ["Correzione applicata", `${v.fix} px`],
    ["Altezza della pagina (innerHeight)", `${v.innerHeight} px`],
    ["Altezza visibile (visualViewport)", v.vvHeight === null ? "non disponibile" : `${v.vvHeight} px`],
    ["Spostamento visibile (offsetTop)", v.vvOffsetTop === null ? "non disponibile" : `${v.vvOffsetTop} px`],
    ["Altezza del documento (clientHeight)", `${v.clientHeight} px`],
    ["Altezza dello schermo", `${v.screenHeight} px`],
    ["Margini sicuri (sopra · sotto)", `${v.safeTop} · ${v.safeBottom} px`],
    ["Pagina scorsa di", `${v.scrollY} px`],
    ["App installata", v.standalone ? "sì" : "no"],
  ];
  return (
    <Section>
      <details className="group overflow-hidden rounded-2xl bg-card">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-base font-semibold hover:bg-fill/60 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">Misure dello schermo</span>
          <ChevronDownIcon className="size-5 shrink-0 text-muted transition-transform duration-300 ease-spring group-open:rotate-180" />
        </summary>
        <dl className="divide-y divide-line px-4 pb-2">
          {rows.map(([k, val]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="min-w-0 text-sm text-muted">{k}</dt>
              <dd className="shrink-0 text-base font-semibold tabular-nums">{val}</dd>
            </div>
          ))}
        </dl>
      </details>
    </Section>
  );
}
