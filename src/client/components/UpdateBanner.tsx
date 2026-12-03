import { useState } from "react";
import { applyUpdate, isOutdated, useLatestVersion } from "../lib/update";
import { RefreshIcon } from "./icons";
import { Spinner } from "./ui";

/** Avviso «Nuova versione disponibile»: un tocco e l'app si aggiorna. */
export function UpdateBanner() {
  const latest = useLatestVersion();
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (!isOutdated(latest.data) || dismissed === latest.data!.build) return null;
  return (
    <div
      role="status"
      className="glass-strong fixed inset-x-4 top-[calc(env(safe-area-inset-top)+var(--top-clear,0px)+4.25rem)] z-40 mx-auto flex max-w-md animate-pop-in items-center gap-3 rounded-full py-1.5 pr-1.5 pl-4 text-base lg:top-6"
    >
      <RefreshIcon className="size-5 shrink-0 text-brand-ink" />
      <span className="min-w-0 flex-1 leading-tight">
        È uscita la versione <b className="tabular-nums">{latest.data!.version}</b>
      </span>
      <button onClick={() => setDismissed(latest.data!.build)} className="min-h-11 shrink-0 rounded-full px-2 text-[0.9375rem] font-semibold text-muted active:bg-ink/[.07]">
        Dopo
      </button>
      <button
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void applyUpdate();
        }}
        className="glass-tint inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 font-semibold active:scale-95"
      >
        {busy && <Spinner className="size-4" />}
        Aggiorna
      </button>
    </div>
  );
}
