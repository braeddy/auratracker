import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { EMOJI_GROUPS } from "../../shared/emoji";
import { ClockIcon, CloseIcon } from "./icons";
import { cx } from "./ui";

const RECENT_KEY = "aura:emoji-recenti";
const RECENT_MAX = 24;

function readRecent(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function saveRecent(emoji: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([emoji, ...readRecent().filter((e) => e !== emoji)].slice(0, RECENT_MAX)));
  } catch {
    // archivio pieno o disattivato: pazienza
  }
}

/**
 * Pannello delle emoji (dalla 2.21.0) per reagire con un'emoji a scelta. È una «tastiera delle emoji» dell'app:
 * il browser non permette di aprire solo la tastiera emoji di sistema, e un campo di testo aprirebbe quella normale.
 * Gruppi come sulla tastiera, più le usate di recente (salvate sul dispositivo).
 */
export function EmojiPicker({ selected, onPick, onClose }: { selected: ReadonlySet<string>; onPick: (emoji: string) => void; onClose: () => void }) {
  const [recent] = useState(readRecent);
  const [group, setGroup] = useState(recent.length > 0 ? "recenti" : EMOJI_GROUPS[0]!.id);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const tabs = [...(recent.length > 0 ? [{ id: "recenti", label: "Usate di recente", icon: "", emojis: recent }] : []), ...EMOJI_GROUPS];
  const current = tabs.find((t) => t.id === group) ?? tabs[0]!;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Scegli un'emoji" className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="pb-safe flex h-[min(30rem,80dvh)] w-full max-w-md animate-pop-in flex-col overflow-hidden rounded-t-3xl bg-canvas sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-1">
          <h2 className="text-lg font-extrabold">{current.label}</h2>
          <button type="button" onClick={onClose} aria-label="Chiudi" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-fill">
            <CloseIcon className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-2">
          <div className="grid grid-cols-8 gap-0.5">
            {current.emojis.map((e) => (
              <button
                key={e}
                type="button"
                aria-label={e}
                aria-pressed={selected.has(e)}
                onClick={() => {
                  saveRecent(e);
                  onPick(e);
                }}
                className={cx("grid aspect-square place-items-center rounded-xl text-[1.625rem] transition active:scale-90", selected.has(e) ? "bg-brand-soft ring-2 ring-brand" : "hover:bg-fill")}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
        {/* i gruppi in basso, come sulla tastiera delle emoji */}
        <div role="tablist" aria-label="Gruppi di emoji" className="no-scrollbar flex shrink-0 gap-0.5 overflow-x-auto border-t border-line px-2 py-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === current.id}
              aria-label={t.label}
              onClick={() => setGroup(t.id)}
              className={cx("grid size-11 shrink-0 place-items-center rounded-full text-xl transition", t.id === current.id ? "bg-fill" : "opacity-60 hover:opacity-100")}
            >
              {t.icon || <ClockIcon className="size-5" />}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
