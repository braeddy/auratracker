import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { useId } from "react";
import { Link, useNavigate } from "react-router";
import { BackIcon } from "./icons";

export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "gold";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-aura-500 text-white shadow-lg shadow-aura-500/25 hover:bg-aura-400 active:bg-aura-600",
  gold: "bg-gold-400 text-ink-950 shadow-lg shadow-gold-400/20 hover:bg-gold-300",
  secondary: "bg-ink-800 text-white ring-1 ring-ink-700 hover:bg-ink-700",
  ghost: "text-ink-300 hover:bg-ink-800 hover:text-white",
  danger: "bg-minus/15 text-minus ring-1 ring-minus/30 hover:bg-minus/25",
};

export function Button({
  variant = "primary",
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-5 font-bold transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
        VARIANTS[variant],
        className,
      )}
    >
      {loading ? <Spinner className="size-5" /> : children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Caricamento"
      className={cx("inline-block size-6 animate-spin rounded-full border-2 border-current border-t-transparent", className)}
    />
  );
}

export function FullScreenSpinner() {
  return (
    <div className="grid min-h-dvh place-items-center text-aura-400">
      <Spinner className="size-10" />
    </div>
  );
}

export function Field({
  label,
  error,
  hint,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx("block", className)}>
      <span className="mb-1.5 block text-sm font-semibold text-ink-300">{label}</span>
      <input
        id={id}
        {...rest}
        aria-invalid={!!error}
        className={cx(
          "block min-h-12 w-full rounded-2xl bg-ink-850 px-4 text-white ring-1 ring-ink-700 outline-none placeholder:text-ink-400 focus:ring-2 focus:ring-aura-500",
          error && "ring-minus",
        )}
      />
      {error ? <span className="mt-1 block text-sm text-minus">{error}</span> : hint ? <span className="mt-1 block text-xs text-ink-400">{hint}</span> : null}
    </label>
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
    <label htmlFor={id} className={cx("block", className)}>
      <span className="mb-1.5 flex justify-between text-sm font-semibold text-ink-300">
        {label}
        {counter && <span className="font-normal text-ink-400">{counter}</span>}
      </span>
      <textarea
        id={id}
        {...rest}
        aria-invalid={!!error}
        className={cx(
          "block min-h-24 w-full resize-none rounded-2xl bg-ink-850 px-4 py-3 text-white ring-1 ring-ink-700 outline-none placeholder:text-ink-400 focus:ring-2 focus:ring-aura-500",
          error && "ring-minus",
        )}
      />
      {error && <span className="mt-1 block text-sm text-minus">{error}</span>}
    </label>
  );
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Si è verificato un errore.";
  return (
    <div role="alert" className="rounded-2xl bg-minus/10 p-4 text-sm text-minus ring-1 ring-minus/30">
      <p>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 font-bold underline">
          Riprova
        </button>
      )}
    </div>
  );
}

export function EmptyState({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) {
  return (
    <div className="animate-rise flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 text-5xl">{emoji}</div>
      <h2 className="text-lg font-black">{title}</h2>
      {children && <div className="mt-2 max-w-xs text-sm text-ink-300">{children}</div>}
    </div>
  );
}

/** Intestazione fissa delle schermate, con tasto indietro opzionale. */
export function TopBar({
  title,
  subtitle,
  back,
  right,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: string | true;
  right?: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-white/5 bg-ink-950/80 backdrop-blur-xl">
      <div className="px-safe flex h-14 items-center gap-2">
        {back &&
          (typeof back === "string" ? (
            <Link to={back} aria-label="Indietro" className="-ml-2 grid size-10 place-items-center rounded-full text-ink-300 hover:bg-ink-800">
              <BackIcon />
            </Link>
          ) : (
            <button onClick={() => navigate(-1)} aria-label="Indietro" className="-ml-2 grid size-10 place-items-center rounded-full text-ink-300 hover:bg-ink-800">
              <BackIcon />
            </button>
          ))}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg leading-tight font-black">{title}</h1>
          {subtitle && <p className="truncate text-xs text-ink-400">{subtitle}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-3xl bg-ink-900/80 ring-1 ring-white/5", className)}>{children}</div>;
}
