import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { formatFull } from "../../shared/aura";
import { Avatar } from "../components/Avatar";
import { heroNumberClass } from "../components/Hero";
import { ArrowUpIcon } from "../components/icons";
import { Wordmark } from "../components/Wordmark";
import { buttonClass, cx, RowList, Section } from "../components/ui";

/* Persone ed esempi finti, solo per mostrare come funziona. */
const giulia = { id: "demo-giulia", displayName: "Giulia", avatarUrl: null };
const luca = { id: "demo-luca", displayName: "Luca", avatarUrl: null };
const sara = { id: "demo-sara", displayName: "Sara", avatarUrl: null };
const marco = { id: "demo-marco", displayName: "Marco", avatarUrl: null };

const steps = [
  { emoji: "👋", title: "Aggiungi i tuoi amici", text: "Li cerchi per nome o @username e mandi una richiesta." },
  { emoji: "✍️", title: "Racconta cosa è successo", text: "Scegli uno o più amici, scrivi il fatto, aggiungi una foto o un video, o entrambi." },
  { emoji: "✨", title: "Dai aura", text: "Da −1.000 a +1.000. Anche gli altri suoi amici possono aggiungerne o toglierne." },
];

const posts = [
  {
    author: marco,
    about: luca,
    text: "Ha portato la torta per tutto l'ufficio senza che nessuno glielo chiedesse.",
    gifts: [
      { who: marco, aura: 1000n },
      { who: sara, aura: 800n },
      { who: giulia, aura: 150n },
    ],
  },
  {
    author: sara,
    about: marco,
    text: "Ha messo l'ananas sulla pizza. Davanti a un napoletano.",
    gifts: [
      { who: sara, aura: -900n },
      { who: luca, aura: -650n },
    ],
  },
];

const ranking = [
  { place: "🥇", who: giulia, aura: 12_450n, week: 2_300n },
  { place: "🥈", who: luca, aura: 9_180n, week: 3_150n },
  { place: "🥉", who: sara, aura: 4_020n, week: 400n },
  { place: "4", who: marco, aura: -1_250n, week: -4_200n },
];

const perks = [
  { emoji: "📱", title: "Si installa come un'app", text: "Dal browser del telefono: «Aggiungi alla schermata Home»." },
  { emoji: "🔔", title: "Notifiche", text: "Sai subito quando qualcuno ti dà aura o scrive su di te." },
  { emoji: "🔒", title: "Solo tra amici", text: "Un post lo vedono chi l'ha scritto, la persona e i suoi amici." },
  { emoji: "🏆", title: "Classifica tra amici", text: "Tu e tutti i tuoi amici in classifica, con il podio e l'andamento della settimana." },
];

function Signed({ value, className }: { value: bigint; className?: string }) {
  return (
    <span className={cx("font-bold tabular-nums", value > 0n ? "text-up-ink" : value < 0n ? "text-down-ink" : "text-muted", className)}>
      {formatFull(value, true)}
    </span>
  );
}

function Step({ n, emoji, title, children }: { n: number; emoji: string; title: string; children: ReactNode }) {
  return (
    <li className="rounded-2xl bg-card p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-[1.375rem]">
          {emoji}
        </span>
        <span className="text-sm font-semibold text-muted">Passo {n}</span>
      </div>
      <h3 className="mt-3 text-base font-semibold">{title}</h3>
      <p className="mt-1 text-base text-muted">{children}</p>
    </li>
  );
}

function ExamplePost({ post }: { post: (typeof posts)[number] }) {
  const total = post.gifts.reduce((s, g) => s + g.aura, 0n);
  return (
    <article className="flex flex-col rounded-2xl bg-card p-4">
      <header className="flex items-center gap-3">
        <Avatar user={post.about} size={44} />
        <p className="min-w-0 flex-1 text-base">
          <span className="font-semibold">{post.author.displayName}</span>
          <span className="text-muted"> su </span>
          <span className="font-semibold">{post.about.displayName}</span>
        </p>
        <Signed value={total} className="shrink-0 text-lg" />
      </header>
      <p className="mt-3 flex-1 text-base break-words">{post.text}</p>
      <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Chi ha dato aura">
        {post.gifts.map((g) => (
          <li key={g.who.id} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink/[.07] py-1 pr-3 pl-1 text-sm">
            <Avatar user={g.who} size={28} />
            <span className="font-semibold">{g.who.displayName}</span>
            <Signed value={g.aura} />
          </li>
        ))}
      </ul>
    </article>
  );
}

/** La pagina che vede chi apre il sito senza aver fatto l'accesso. */
export function LandingPage() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 2);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <header className="edge-top pt-safe sticky top-0 z-20" data-scrolled={scrolled || undefined}>
        <div className="mx-auto flex min-h-15 max-w-6xl items-center justify-between gap-3 px-4 lg:px-6">
          <Link to="/" aria-label="AuraTracker" className="flex items-center gap-2.5">
            <img src="/icons/icon-192.png" alt="" className="size-9 rounded-[0.6rem]" />
            <Wordmark className="text-[1.5rem]" />
          </Link>
          <Link to="/login" className={buttonClass("secondary", "sm")}>
            Accedi
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-10 lg:px-6">
        {/* In cima: cos'è, l'azione principale e il riquadro scuro */}
        <div className="grid items-center gap-8 pt-6 pb-12 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pt-14 lg:pb-20">
          <div className="animate-rise-in">
            <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand-ink">
              ✨ Il gioco dell'aura tra amici
            </p>
            <h1 className="text-[2.5rem] leading-[1.05] font-extrabold tracking-[-0.035em] text-balance lg:text-[3.75rem]">
              Chi ha più aura tra i tuoi amici?
            </h1>
            <p className="mt-4 max-w-xl text-lg text-muted text-pretty">
              Racconta cosa hanno combinato i tuoi amici e dagli aura: tanta se se la meritano, in negativo se proprio no. Gli altri dicono la loro, la classifica fa il resto.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link to="/registrati" className={cx(buttonClass("primary"), "shrink-0 whitespace-nowrap")}>
                Crea il tuo account
              </Link>
              <p className="text-sm text-muted sm:px-2">Gratis, senza pubblicità. Ci vuole un minuto.</p>
            </div>
          </div>

          <section className="hero-surface animate-rise-in rounded-3xl p-5 pt-6 lg:p-7 lg:pt-8" aria-label="Esempio: l'aura di Giulia">
            <div className="flex items-center gap-3">
              <Avatar user={giulia} size={44} />
              <div className="min-w-0">
                <p className="font-semibold">Giulia</p>
                <p className="text-sm text-white/75">@giulia · 1ª tra i suoi amici</p>
              </div>
            </div>
            <p className="mt-6 text-base text-white/75">Aura di questa stagione</p>
            <p className={cx(heroNumberClass, "mt-1 text-up-ink")}>{formatFull(12_450n, true)}</p>
            <p className="mt-2 text-white/75">
              <span className="font-semibold text-white">{formatFull(2_300n, true)}</span> negli ultimi 7 giorni
            </p>
            <div
              className="mt-4 h-3 overflow-hidden rounded-full bg-white/12"
              role="meter"
              aria-valuenow={78}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Distanza dal suo record"
            >
              <div className="h-full w-[78%] origin-left animate-fill-in rounded-full bg-hero-accent" />
            </div>
            <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
              {[
                { k: "Post su di lei", v: "18" },
                { k: "Record", v: formatFull(3_000n, true) },
                { k: "Amici", v: "24" },
              ].map((s) => (
                <div key={s.k} className="flex min-h-16 flex-col-reverse items-center justify-center rounded-2xl bg-white/10 px-2 py-2">
                  <dt className="text-sm text-white/75">{s.k}</dt>
                  <dd className="text-lg font-extrabold tabular-nums">{s.v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <Section title="Come funziona" className="mb-12">
          <ol className="grid gap-3 sm:grid-cols-3">
            {steps.map((s, i) => (
              <Step key={s.title} n={i + 1} emoji={s.emoji} title={s.title}>
                {s.text}
              </Step>
            ))}
          </ol>
        </Section>

        <div className="mb-12 grid gap-x-6 lg:grid-cols-[1.4fr_1fr]">
          <Section title="Ogni fatto ha il suo prezzo">
            <div className="grid gap-3 md:grid-cols-2">
              {posts.map((p) => (
                <ExamplePost key={p.text} post={p} />
              ))}
            </div>
          </Section>

          <Section title="La classifica tra amici">
            <RowList>
              {ranking.map((r) => (
                <div key={r.who.id} className="flex min-h-14 items-center gap-3 px-4 py-3">
                  <span aria-hidden className="grid size-8 shrink-0 place-items-center text-[1.375rem] font-bold text-muted">
                    {r.place}
                  </span>
                  <Avatar user={r.who} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{r.who.displayName}</span>
                    <span className={cx("inline-flex items-center gap-0.5 text-sm font-semibold", r.week >= 0n ? "text-up-ink" : "text-down-ink")}>
                      <ArrowUpIcon className={cx("size-3.5", r.week < 0n && "rotate-180")} strokeWidth={2.6} aria-hidden />
                      {formatFull(r.week, true)} in 7 giorni
                    </span>
                  </span>
                  <Signed value={r.aura} className="shrink-0 text-lg" />
                </div>
              ))}
            </RowList>
          </Section>
        </div>

        <Section title="Pensata per il telefono" className="mb-12">
          <RowList className="sm:grid sm:grid-cols-2 sm:divide-y-0">
            {perks.map((p) => (
              <div key={p.title} className="flex min-h-14 items-start gap-3 px-4 py-4 sm:border-line sm:[&:nth-child(n+3)]:border-t">
                <span aria-hidden className="grid size-8 shrink-0 place-items-center text-[1.375rem]">
                  {p.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{p.title}</span>
                  <span className="block text-base text-muted">{p.text}</span>
                </span>
              </div>
            ))}
          </RowList>
        </Section>

        <section className="flex flex-col items-center rounded-3xl bg-card px-5 py-10 text-center">
          <img src="/icons/icon-192.png" alt="" className="mb-4 size-16 rounded-[1.1rem]" />
          <h2 className="text-[1.75rem] leading-tight font-extrabold tracking-[-0.025em] text-balance">Quanta aura hai, secondo i tuoi amici?</h2>
          <p className="mt-2 max-w-md text-base text-muted">C'è solo un modo per scoprirlo.</p>
          <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row">
            <Link to="/registrati" className={buttonClass("dark")}>
              Inizia ora
            </Link>
            <Link to="/login" className="min-h-11 px-3 py-2 text-[0.9375rem] font-semibold text-brand-ink">
              Ho già un account
            </Link>
          </div>
        </section>

        <footer className="pb-safe mt-8 flex flex-col items-center gap-1 text-center">
          <Wordmark className="text-xl" />
          <p className="text-sm text-muted">Il gioco dell'aura tra amici.</p>
          <div className="flex">
            <Link to="/termini" className="min-h-11 px-3 py-2 text-sm font-semibold text-muted underline-offset-2 hover:underline">
              Termini d'uso
            </Link>
            <Link to="/privacy" className="min-h-11 px-3 py-2 text-sm font-semibold text-muted underline-offset-2 hover:underline">
              Privacy
            </Link>
            <Link to="/supporto" className="min-h-11 px-3 py-2 text-sm font-semibold text-muted underline-offset-2 hover:underline">
              Supporto
            </Link>
          </div>
        </footer>
      </main>
    </>
  );
}
