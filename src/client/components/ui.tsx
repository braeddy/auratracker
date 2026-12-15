import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { BackIcon, ChevronRightIcon, InfoIcon, LoaderIcon } from "./icons";
import { NotificationBell } from "./NotificationBell";

export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

/* ───────────── Pulsanti (sempre a pillola) ───────────── */

type Variant = "primary" | "secondary" | "dark" | "danger" | "ghost";
const VARIANTS: Record<Variant, string> = {
  primary: "glass-tint hover:brightness-105", // l'azione della schermata: una sola
  secondary: "bg-ink/[.07] text-ink hover:bg-ink/10",
  dark: "bg-ink text-canvas active:opacity-90",
  danger: "bg-bad-soft text-bad-ink",
  ghost: "text-brand-ink hover:bg-ink/[.05]",
};
const SIZES = { md: "min-h-13 rounded-full px-6 py-2 text-lg", sm: "min-h-11 rounded-full px-4 py-1.5 text-base" };

export const buttonClass = (variant: Variant = "primary", size: keyof typeof SIZES = "md") =>
  cx(
    "inline-flex items-center justify-center gap-2 text-center leading-tight font-semibold",
    "transition-[transform,background-color,filter] duration-300 ease-spring active:scale-[.97]",
    "disabled:pointer-events-none disabled:opacity-50",
    SIZES[size],
    VARIANTS[variant],
  );

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: keyof typeof SIZES; loading?: boolean }) {
  return (
    <button {...rest} disabled={disabled || loading} aria-busy={loading || undefined} className={cx(buttonClass(variant, size), className)}>
      {loading && <Spinner className="size-5" />}
      {children}
    </button>
  );
}

/** Pulsante tondo di vetro (barra in alto, chiudi, azioni che galleggiano). */
export function RoundButton({ className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={cx("glass grid size-11 shrink-0 place-items-center rounded-full text-ink transition-transform duration-300 ease-spring active:scale-90", className)}
    >
      {children}
    </button>
  );
}

/** Rotellina: gira lo span che la contiene (animato dalla GPU, fluido anche su iPhone), non l'SVG. */
export function Spinner({ className, label = "Caricamento" }: { className?: string; label?: string }) {
  return (
    <span role="status" aria-label={label} className={cx("inline-block size-6 shrink-0 animate-spin will-change-transform", className)}>
      <LoaderIcon className="block size-full" aria-hidden />
    </span>
  );
}

export function FullScreenSpinner() {
  return (
    <div className="grid min-h-dvh place-items-center text-brand-ink">
      <Spinner className="size-9" />
    </div>
  );
}

/* ───────────── Campi ───────────── */

export const inputClass = cx(
  "h-12 w-full rounded-xl border border-line bg-field px-4 text-base text-ink outline-none transition",
  "placeholder:text-muted/80 focus:border-brand focus:ring-2 focus:ring-brand/20",
);

/**
 * Per i campi che non sono un login (dalla 2.10.6; richiesta dell'utente: nell'app installata su iPhone, in
 * alcuni campi come la nuova attività della bacheca, compariva la richiesta di inserire una password).
 * Senza indicazioni iOS indovina: un modulo con un campo di testo solo e un pulsante gli sembra un login e
 * propone le password salvate. `autocomplete="off"` gli dice che lì non c'è niente da riempire; gli attributi
 * `data-*` fanno lo stesso con i gestori di password più diffusi (1Password, LastPass, Dashlane).
 * Accesso e registrazione (`AuthPages`) indicano invece `username`/`current-password`/`new-password`.
 */
export const noAutofill = {
  autoComplete: "off",
  "data-1p-ignore": "true",
  "data-lpignore": "true",
  "data-form-type": "other",
} as const;

export function Field({
  label,
  error,
  hint,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-base font-semibold">
        {label}
      </label>
      <input
        id={id}
        // i campi di accesso dicono già cosa sono (username, password): lì le password salvate servono
        {...(rest.autoComplete ? {} : noAutofill)}
        {...rest}
        aria-invalid={!!error}
        aria-describedby={error || hint ? `${id}-d` : undefined}
        className={cx(inputClass, error && "border-bad focus:border-bad focus:ring-bad/20")}
      />
      {(error || hint) && (
        <p id={`${id}-d`} className={cx("mt-1.5 text-sm", error ? "font-semibold text-bad-ink" : "text-muted")}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function TextArea({
  label,
  error,
  counter,
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; counter?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between gap-3 text-base font-semibold">
        {label}
        {counter && <span className="text-sm font-normal text-muted tabular-nums">{counter}</span>}
      </label>
      <textarea
        id={id}
        {...noAutofill}
        {...rest}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-d` : undefined}
        className={cx(inputClass, "block h-auto min-h-28 resize-none py-3 leading-relaxed", error && "border-bad focus:border-bad focus:ring-bad/20")}
      />
      {error && (
        <p id={`${id}-d`} className="mt-1.5 text-sm font-semibold text-bad-ink">
          {error}
        </p>
      )}
    </div>
  );
}

/* ───────────── Avvisi e stati ───────────── */

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Si è verificato un errore. Riprova.";
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl bg-bad-soft p-3 text-bad-ink">
      <p className="min-w-0 flex-1 text-base">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="min-h-11 shrink-0 rounded-full px-3 text-base font-bold active:bg-ink/[.07]">
          Riprova
        </button>
      )}
    </div>
  );
}

export function Notice({ children, tone = "brand", icon }: { children: ReactNode; tone?: "brand" | "warn"; icon?: ReactNode }) {
  return (
    <div className={cx("flex gap-3 rounded-xl p-3", tone === "warn" ? "bg-warn-soft" : "bg-brand-soft")}>
      <span className={cx("mt-0.5 shrink-0", tone === "warn" ? "text-warn-ink" : "text-brand-ink")}>{icon ?? <InfoIcon className="size-5" />}</span>
      <div className="min-w-0 flex-1 text-base leading-snug">{children}</div>
    </div>
  );
}

export function EmptyState({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) {
  return (
    <div className="animate-rise-in flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 grid size-14 place-items-center rounded-2xl bg-brand-soft text-[1.75rem]">{emoji}</div>
      <h2 className="text-lg font-bold">{title}</h2>
      {children && <div className="mt-1 max-w-sm text-base text-muted">{children}</div>}
    </div>
  );
}

/* ───────────── Superfici ───────────── */

/** Riquadro pieno: niente bordo, niente ombra. */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-2xl bg-card", className)}>{children}</div>;
}

/** Sezione con il titolo fuori dal riquadro. */
export function Section({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("mb-6", className)}>
      {(title || action) && (
        <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
          {title && <h2 className="min-w-0 text-lg leading-tight font-bold">{title}</h2>}
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Contenitore di righe stile Impostazioni di iOS. */
export function RowList({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("divide-y divide-line overflow-hidden rounded-2xl bg-card", className)}>{children}</div>;
}

const rowClass = "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-base transition-colors hover:bg-fill/60 active:bg-fill";

function RowInner({ icon, title, detail, value, chevron }: { icon?: ReactNode; title: ReactNode; detail?: ReactNode; value?: ReactNode; chevron?: boolean }) {
  return (
    <>
      {icon && <span className="grid size-8 shrink-0 place-items-center text-[1.375rem]">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{title}</span>
        {detail && <span className="block text-sm text-muted">{detail}</span>}
      </span>
      {value !== undefined && <span className="shrink-0 text-muted tabular-nums">{value}</span>}
      {chevron && <ChevronRightIcon className="size-5 shrink-0 text-muted" />}
    </>
  );
}

export function RowLink({ to, ...p }: { to: string; icon?: ReactNode; title: ReactNode; detail?: ReactNode; value?: ReactNode }) {
  return (
    <Link to={to} className={rowClass}>
      <RowInner {...p} chevron />
    </Link>
  );
}

export function RowButton({ onClick, danger, disabled, ...p }: { onClick: () => void; danger?: boolean; disabled?: boolean; icon?: ReactNode; title: ReactNode; detail?: ReactNode; value?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cx(rowClass, danger && "text-bad-ink", "disabled:opacity-50")}>
      <RowInner {...p} />
    </button>
  );
}

/* ───────────── Controlli ───────────── */

/** Interruttore come iOS (51 × 31). */
export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={cx("flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3", disabled && "cursor-not-allowed opacity-60")}>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="mt-0.5 block text-sm text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className="relative h-[31px] w-[51px] shrink-0 rounded-full bg-fill-strong transition-colors duration-300 peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand-ink after:absolute after:top-[2px] after:left-[2px] after:size-[27px] after:rounded-full after:bg-white after:shadow-[0_2px_6px_rgba(0,0,0,.18),0_0_0_.5px_rgba(0,0,0,.06)] after:transition-transform after:duration-300 after:ease-spring peer-checked:after:translate-x-5"
      />
    </label>
  );
}

/** Selettore a segmenti con la pillola che scivola. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: T; label: ReactNode }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const i = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="radiogroup" aria-label={label} className="relative flex rounded-full bg-ink/[.07] p-1">
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-full bg-thumb shadow-[0_1px_2px_rgba(0,0,0,.1),0_4px_12px_-4px_rgba(0,0,0,.16)] transition-transform duration-500 ease-spring"
        style={{ width: `calc((100% - .5rem) / ${options.length})`, transform: `translateX(${i * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx("relative min-h-10 flex-1 basis-0 rounded-full px-2 font-semibold transition-colors", o.value === value ? "text-ink" : "text-muted")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Chip: spento grigio, attivo colore pieno (niente vetro). */
export function chipClass(active: boolean) {
  return cx(
    "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-base font-medium transition active:scale-95",
    active ? "bg-brand text-white" : "bg-ink/[.07] hover:bg-ink/10",
  );
}

/* ───────────── Pagina: barra in alto e contenuto ───────────── */

/**
 * Barra in alto senza fondo: il velo compare solo quando la pagina scorre.
 * Con `large` il titolo grande sta sotto la barra e, quando esce, compare quello piccolo al centro; se a sinistra non c'è altro (Amici, Classifica) sta direttamente nella barra.
 */
export function TopBar({
  title,
  subtitle,
  back,
  right,
  left,
  large = false,
  bell,
  smallTitleClassName,
}: {
  title: string;
  subtitle?: ReactNode;
  back?: string | true;
  right?: ReactNode;
  /** Al posto della freccia indietro (es. «‹ Amici»). */
  left?: ReactNode;
  large?: boolean;
  /** Campanella delle notifiche a destra: di base sulle pagine principali (quelle con il titolo grande). */
  bell?: boolean;
  /** Classi in più per il titolo piccolo al centro (es. nasconderlo sul telefono quando a sinistra c'è il nome dell'app). */
  smallTitleClassName?: string;
}) {
  const showBell = bell ?? large;
  // Amici e Classifica (titolo grande senza nient'altro a sinistra): il titolo sta nella barra, accanto alla campanella.
  // Prima stava in una riga sua sotto una barra vuota con solo la campanella, e la pagina partiva troppo in basso (1.6.7).
  // Dalla 2.30.0 anche con la freccia indietro (Notifiche): il titolo sta accanto alla freccia, allineato alle altre pagine.
  const titleInBar = large && !left && !subtitle;
  const bigBelow = large && !titleInBar;
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [smallTitle, setSmallTitle] = useState(!bigBelow);
  const bigRef = useRef<HTMLHeadingElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 2);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!bigBelow || !bigRef.current) return;
    // il titolo grande «sparisce» quando passa sotto la barra: si usa la sua altezza vera (striscia dell'ora e --top-clear comprese)
    const barHeight = headerRef.current?.offsetHeight ?? 64;
    const io = new IntersectionObserver(([e]) => setSmallTitle(!e!.isIntersecting), { rootMargin: `-${barHeight}px 0px 0px 0px` });
    io.observe(bigRef.current);
    return () => io.disconnect();
  }, [bigBelow]);

  const backButton =
    back &&
    (typeof back === "string" ? (
      <Link to={back} aria-label="Indietro" className="glass grid size-11 place-items-center rounded-full text-ink transition-transform duration-300 ease-spring active:scale-90">
        <BackIcon className="size-6" />
      </Link>
    ) : (
      <RoundButton onClick={() => navigate(-1)} aria-label="Indietro">
        <BackIcon className="size-6" />
      </RoundButton>
    ));

  return (
    <>
      <header ref={headerRef} data-scrolled={scrolled || undefined} className="edge-top pt-safe sticky top-0 z-20">
        <div
          className={cx(
            "mx-auto grid min-h-15 max-w-2xl items-center gap-2 px-3",
            // titolo nella barra: la colonna di sinistra prende tutto lo spazio (con la freccia il titolo non si taglia)
            titleInBar ? "grid-cols-[minmax(0,1fr)_auto_auto]" : "grid-cols-[1fr_minmax(0,auto)_1fr]",
          )}
        >
          <div className="flex min-w-0 justify-start">
            {titleInBar ? (
              <div className="flex min-w-0 items-center gap-2">
                {backButton}
                <h1 className={cx("truncate text-[2rem] leading-tight font-extrabold tracking-[-0.025em]", !back && "pl-1")}>{title}</h1>
              </div>
            ) : (
              (left ?? backButton)
            )}
          </div>
          <div
            className={cx(
              "min-w-0 text-center transition-[opacity,transform] duration-300 ease-soft",
              smallTitle ? "opacity-100" : "translate-y-1 opacity-0",
              titleInBar && "invisible w-0",
              smallTitleClassName,
            )}
            aria-hidden={titleInBar || (large && !smallTitle)}
          >
            <p className="truncate text-[1.0625rem] font-semibold">{title}</p>
            {subtitle && !large && <p className="truncate text-sm text-muted">{subtitle}</p>}
          </div>
          <div className="flex justify-end gap-2">
            {right}
            {showBell && <NotificationBell />}
          </div>
        </div>
      </header>
      {bigBelow && (
        <div className="mx-auto w-full max-w-2xl px-4 pb-3 lg:px-6">
          <h1 ref={bigRef} className="text-[2.125rem] leading-tight font-extrabold tracking-[-0.025em] text-balance">
            {title}
          </h1>
          {subtitle && <p className="mt-0.5 text-base text-muted">{subtitle}</p>}
        </div>
      )}
      {!large && <h1 className="sr-only">{title}</h1>}
    </>
  );
}

/** Contenuto della pagina, con i margini e la larghezza giusti. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cx("mx-auto w-full max-w-2xl px-4 pt-2 pb-4 lg:px-6", className)}>{children}</main>;
}
