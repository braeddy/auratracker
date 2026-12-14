import { useId, useState } from "react";
import { parseShorthand, VOTE_LIMIT } from "../../shared/aura";
import { ArrowDownIcon, ArrowUpIcon } from "./icons";
import { cx, noAutofill } from "./ui";

export type VoteParse = { ok: true; value: string } | { ok: false; error: string | null };

/** Segno e testo scritto → valore esatto (stringa intera) o errore. Accetta anche 1k o 0,5k. */
export function evaluate(sign: 1 | -1, text: string): VoteParse {
  if (!text.trim()) return { ok: false, error: null };
  const abs = parseShorthand(text);
  if (abs === null) return { ok: false, error: "Valore non valido. Usa numeri interi, es. 150 o 2.500." };
  if (abs > VOTE_LIMIT) return { ok: false, error: "Il massimo è 1.000 (in positivo o in negativo)." };
  const v = sign === 1 ? abs : -abs;
  return { ok: true, value: v.toString() };
}

/** L'aggiunta già data (stringa decimale) → direzione e cifra da mostrare. */
function splitInitial(initial?: string | null): { sign: 1 | -1; text: string } {
  if (!initial) return { sign: 1, text: "" };
  const v = BigInt(initial);
  return { sign: v < 0n ? -1 : 1, text: (v < 0n ? -v : v).toString() };
}

/** Cifre pronte: un tocco e sono scelte (la direzione la dicono «Dai aura» / «Togli aura»). */
const PRESETS: Array<[label: string, value: string]> = [
  ["10", "10"],
  ["50", "50"],
  ["100", "100"],
  ["250", "250"],
  ["500", "500"],
  ["1.000", "1000"],
];

/**
 * Scelta dell'aura nel nuovo post (dalla 1.7.2, «proposta C»): prima la direzione con due pulsanti
 * con le parole, verde e rosso, poi la cifra con un tocco su quelle pronte. Il numero grande al centro
 * è un campo: toccandolo si scrive a mano (dalla 2.27.0 col tastierino numerico, come per un numero di telefono:
 * la direzione la scelgono i pulsanti; incollando valgono ancora 1k o un «-» iniziale, che sceglie «Togli»).
 * Massimo ±1.000. Il valore esce sempre come stringa intera esatta.
 * Dalla 1.8.2 è lo stesso anche per dare o cambiare l'aura nel feed e nella pagina del post
 * (prima c'era `VoteInput`, con +/− e otto cifre); `initial` è l'aggiunta già data.
 */
export function AuraPicker({ onChange, initial }: { onChange: (parsed: VoteParse) => void; initial?: string | null }) {
  const id = useId();
  const [sign, setSign] = useState<1 | -1>(() => splitInitial(initial).sign);
  const [text, setText] = useState(() => splitInitial(initial).text);
  const parsed = evaluate(sign, text);
  const up = sign === 1;

  function update(next: { sign?: 1 | -1; text?: string }) {
    let s = next.sign ?? sign;
    let t = next.text ?? text;
    const m = /^\s*([+\-−–])/.exec(t);
    if (m) {
      s = m[1] === "+" ? 1 : -1;
      t = t.slice(m[0].length);
    }
    setSign(s);
    setText(t);
    onChange(evaluate(s, t));
  }

  const error = !parsed.ok && parsed.error ? parsed.error : null;

  return (
    <div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Dai o togli aura">
        {([1, -1] as const).map((s) => {
          const on = sign === s;
          const Icon = s === 1 ? ArrowUpIcon : ArrowDownIcon;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={on}
              onClick={() => update({ sign: s })}
              className={cx(
                "flex h-12 items-center justify-center gap-2 rounded-2xl text-[1.0625rem] font-bold transition duration-300 ease-spring active:scale-[.97]",
                on
                  ? s === 1
                    ? "bg-up text-white shadow-[0_8px_18px_-10px_var(--color-up)]"
                    : "bg-down text-white shadow-[0_8px_18px_-10px_var(--color-down)]"
                  : "bg-fill text-muted",
              )}
            >
              <Icon className="size-5" strokeWidth={2.6} />
              {s === 1 ? "Dai aura" : "Togli aura"}
            </button>
          );
        })}
      </div>

      <div className="mt-1.5 flex items-center justify-center">
        <span aria-hidden className={cx("text-[2.5rem] leading-none font-extrabold", text ? (up ? "text-up-ink" : "text-down-ink") : "text-transparent")}>
          {up ? "+" : "−"}
        </span>
        <label htmlFor={id} className="sr-only">
          Quanta aura
        </label>
        <input
          id={id}
          value={text}
          onChange={(e) => update({ text: e.target.value })}
          placeholder="0"
          inputMode="numeric"
          pattern="[0-9]*"
          enterKeyHint="done"
          {...noAutofill}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby={`${id}-hint`}
          size={Math.max(1, text.length)}
          className={cx(
            "field-sizing-content min-w-[1ch] bg-transparent p-0 text-center text-[2.5rem] leading-tight font-extrabold tracking-[-0.03em] tabular-nums outline-none placeholder:text-muted/50",
            up ? "text-up-ink" : "text-down-ink",
          )}
        />
      </div>
      {/* sotto il numero solo l'eventuale errore (dalla 1.7.2 niente «Dai a …»: lo dicono già i pulsanti) */}
      <p id={`${id}-hint`} aria-live="polite" className={cx("text-center text-sm font-semibold text-bad-ink", !error && "sr-only")}>
        {error}
      </p>

      <div className="mt-2.5 grid grid-cols-6 gap-1.5" role="group" aria-label="Cifre pronte">
        {PRESETS.map(([label, value]) => {
          const on = parsed.ok && text === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              onClick={() => update({ text: value })}
              className={cx(
                "h-11 rounded-xl text-[0.9375rem] font-bold tabular-nums transition duration-300 ease-spring active:scale-95",
                on ? (up ? "bg-up-soft text-up-ink ring-2 ring-up" : "bg-down-soft text-down-ink ring-2 ring-down") : "bg-fill text-ink",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
