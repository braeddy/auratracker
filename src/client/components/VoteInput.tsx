import { useId, useState } from "react";
import { formatFull, parseShorthand, VOTE_LIMIT } from "../../shared/aura";
import { MinusIcon, PlusIcon } from "./icons";
import { chipClass, cx } from "./ui";

const QUICK: Array<[string, string]> = [
  ["100", "100"],
  ["1K", "1k"],
  ["10K", "10k"],
  ["100K", "100k"],
  ["1M", "1M"],
  ["10M", "10M"],
  ["100M", "100M"],
  ["1 Mld", "1mld"],
  ["10 Mld", "10mld"],
  ["100 Mld", "100mld"],
];

/** Unità rapide: con la tastiera numerica non si possono scrivere lettere, quindi i suffissi sono tasti. */
const UNITS: Array<[string, string]> = [
  ["mila", "k"],
  ["Mln", "M"],
  ["Mld", "mld"],
];
const SUFFIX_RE = /\s*([a-zA-Z]+)\s*$/;

export type VoteParse = { ok: true; value: string } | { ok: false; error: string | null };

function evaluate(sign: 1 | -1, text: string): VoteParse {
  if (!text.trim()) return { ok: false, error: null };
  const abs = parseShorthand(text);
  if (abs === null) return { ok: false, error: "Valore non valido. Usa numeri interi, es. 1500, 5k, 2,5M, 3mld." };
  if (abs > VOTE_LIMIT) return { ok: false, error: "Il massimo è 1.000 miliardi (in positivo o in negativo)." };
  const v = sign === 1 ? abs : -abs;
  return { ok: true, value: v.toString() };
}

function splitInitial(initial?: string | null): { sign: 1 | -1; text: string } {
  if (!initial) return { sign: 1, text: "" };
  const v = BigInt(initial);
  return { sign: v < 0n ? -1 : 1, text: (v < 0n ? -v : v).toString() };
}

/**
 * Inserimento del voto per numeri enormi: segno con +/−, campo con scorciatoie (5k, 2,5M, 3mld, 3B),
 * pulsanti rapidi e anteprima per esteso. Il valore esce sempre come stringa intera esatta.
 */
export function VoteInput({
  initial,
  onChange,
  autoFocus,
  big = false,
  subject,
}: {
  initial?: string | null;
  onChange: (parsed: VoteParse) => void;
  autoFocus?: boolean;
  /** Versione in evidenza (pagina del nuovo post): numero e anteprima più grandi. */
  big?: boolean;
  /** Nome di chi riceve l'aura, mostrato nell'anteprima. */
  subject?: string;
}) {
  const id = useId();
  const [{ sign, text }, setState] = useState(() => splitInitial(initial));
  const parsed = evaluate(sign, text);

  function update(next: { sign?: 1 | -1; text?: string }) {
    let s = next.sign ?? sign;
    let t = next.text ?? text;
    // Un segno digitato nel campo diventa il segno del voto.
    const m = /^\s*([+\-−–])/.exec(t);
    if (m) {
      s = m[1] === "+" ? 1 : -1;
      t = t.slice(m[0].length);
    }
    setState({ sign: s, text: t });
    onChange(evaluate(s, t));
  }

  const positive = sign === 1;
  const activeUnit = SUFFIX_RE.exec(text)?.[1]?.toLowerCase() ?? null;

  function setUnit(suffix: string) {
    const base = text.replace(SUFFIX_RE, "").trim();
    const same = activeUnit === suffix.toLowerCase();
    update({ text: same ? base : `${base || "1"}${suffix}` });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-stretch gap-2">
        <div className="flex shrink-0 rounded-full bg-ink/[.07] p-1" role="group" aria-label="Segno del voto">
          <button
            type="button"
            aria-label="Aura guadagnata (positiva)"
            aria-pressed={positive}
            onClick={() => update({ sign: 1 })}
            className={cx("grid place-items-center rounded-full transition-colors duration-300", big ? "w-16" : "w-12", positive ? "bg-up text-white" : "text-muted")}
          >
            <PlusIcon className="size-6" strokeWidth={2.6} />
          </button>
          <button
            type="button"
            aria-label="Aura persa (negativa)"
            aria-pressed={!positive}
            onClick={() => update({ sign: -1 })}
            className={cx("grid place-items-center rounded-full transition-colors duration-300", big ? "w-16" : "w-12", !positive ? "bg-down text-white" : "text-muted")}
          >
            <MinusIcon className="size-6" strokeWidth={2.6} />
          </button>
        </div>
        <label htmlFor={id} className="sr-only">
          Valore del voto
        </label>
        <input
          id={id}
          value={text}
          onChange={(e) => update({ text: e.target.value })}
          placeholder="0"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={autoFocus}
          aria-invalid={!!(!parsed.ok && parsed.error)}
          aria-describedby={`${id}-preview`}
          className={cx(
            "w-full min-w-0 rounded-2xl border border-line bg-field px-4 text-center font-extrabold tracking-[-0.025em] tabular-nums outline-none placeholder:text-muted/50 focus:ring-2",
            big ? "h-20 text-[2.75rem]" : "h-16 text-[2rem]",
            positive ? "focus:border-up focus:ring-up/25" : "focus:border-down focus:ring-down/25",
          )}
        />
      </div>

      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Unità">
        {UNITS.map(([label, suffix]) => (
          <button key={label} type="button" aria-pressed={activeUnit === suffix.toLowerCase()} onClick={() => setUnit(suffix)} className={cx(chipClass(activeUnit === suffix.toLowerCase()), "justify-center font-semibold")}>
            × {label}
          </button>
        ))}
      </div>

      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="group" aria-label="Valori rapidi">
        {QUICK.map(([label, value]) => (
          <button key={label} type="button" onClick={() => update({ text: value })} className={chipClass(false)}>
            {positive ? "+" : "−"}
            {label}
          </button>
        ))}
      </div>

      <p id={`${id}-preview`} aria-live="polite" className={cx("min-h-6 [overflow-wrap:anywhere]", big ? "text-center" : "text-base")}>
        {parsed.ok ? (
          <>
            {big && subject && <span className="block text-base text-muted">{positive ? "Aura che dai a" : "Aura che togli a"} {subject}</span>}
            <span
              className={cx(
                "font-extrabold tabular-nums",
                big ? "block text-[1.75rem] leading-tight tracking-[-0.025em]" : "font-bold",
                BigInt(parsed.value) > 0n ? "text-up-ink" : BigInt(parsed.value) < 0n ? "text-down-ink" : "text-muted",
              )}
            >
              {formatFull(parsed.value, true)} aura
            </span>
          </>
        ) : parsed.error ? (
          <span className="font-semibold text-bad-ink">{parsed.error}</span>
        ) : (
          <span className="text-muted">Scegli + o − e scrivi quanta aura. Per i numeri grandi usa × mila, × Mln o × Mld.</span>
        )}
      </p>
    </div>
  );
}
