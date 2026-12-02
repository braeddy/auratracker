import { useId, useState } from "react";
import { formatFull, parseShorthand, VOTE_LIMIT } from "../../shared/aura";
import { MinusIcon, PlusIcon } from "./icons";
import { cx } from "./ui";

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
}: {
  initial?: string | null;
  onChange: (parsed: VoteParse) => void;
  autoFocus?: boolean;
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
        <div className="flex shrink-0 overflow-hidden rounded-2xl ring-1 ring-ink-700" role="group" aria-label="Segno del voto">
          <button
            type="button"
            aria-label="Aura positiva"
            aria-pressed={positive}
            onClick={() => update({ sign: 1 })}
            className={cx("grid w-12 place-items-center transition", positive ? "bg-plus text-ink-950" : "bg-ink-850 text-ink-400")}
          >
            <PlusIcon className="size-5" strokeWidth={3} />
          </button>
          <button
            type="button"
            aria-label="Aura negativa"
            aria-pressed={!positive}
            onClick={() => update({ sign: -1 })}
            className={cx("grid w-12 place-items-center transition", !positive ? "bg-minus text-ink-950" : "bg-ink-850 text-ink-400")}
          >
            <MinusIcon className="size-5" strokeWidth={3} />
          </button>
        </div>
        <label htmlFor={id} className="sr-only">
          Valore del voto
        </label>
        <input
          id={id}
          value={text}
          onChange={(e) => update({ text: e.target.value })}
          placeholder="es. 1500 o 2,5 + Mln"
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
            "min-h-12 w-full min-w-0 rounded-2xl bg-ink-850 px-4 text-lg font-black tabular-nums ring-1 ring-ink-700 outline-none focus:ring-2",
            positive ? "focus:ring-plus" : "focus:ring-minus",
          )}
        />
      </div>

      <div className="flex gap-1.5" role="group" aria-label="Unità">
        {UNITS.map(([label, suffix]) => (
          <button
            key={label}
            type="button"
            aria-pressed={activeUnit === suffix.toLowerCase()}
            onClick={() => setUnit(suffix)}
            className={cx(
              "min-h-10 flex-1 rounded-xl text-sm font-black ring-1 transition active:scale-95",
              activeUnit === suffix.toLowerCase() ? "bg-aura-500 text-white ring-aura-400" : "bg-ink-850 text-ink-300 ring-ink-700",
            )}
          >
            × {label}
          </button>
        ))}
      </div>

      <div className="-mx-1 flex flex-wrap gap-1.5">
        {QUICK.map(([label, value]) => (
          <button
            key={label}
            type="button"
            onClick={() => update({ text: value })}
            className="rounded-xl bg-ink-800 px-2.5 py-1.5 text-xs font-bold text-ink-300 ring-1 ring-ink-700 transition active:scale-95 active:bg-ink-700"
          >
            {positive ? "+" : "−"}
            {label}
          </button>
        ))}
      </div>

      <p id={`${id}-preview`} aria-live="polite" className="min-h-6 text-sm [overflow-wrap:anywhere]">
        {parsed.ok ? (
          <span className={cx("font-black tabular-nums", BigInt(parsed.value) > 0n ? "text-plus" : BigInt(parsed.value) < 0n ? "text-minus" : "text-ink-300")}>
            {formatFull(parsed.value, true)} aura
          </span>
        ) : parsed.error ? (
          <span className="text-minus">{parsed.error}</span>
        ) : (
          <span className="text-ink-400">Scegli il segno e scrivi quanta aura.</span>
        )}
      </p>
    </div>
  );
}
