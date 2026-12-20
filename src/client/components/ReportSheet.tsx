import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { REPORT_REASONS, REPORT_REASONS_BY_KIND, type ReportKind, type ReportReason } from "../../shared/schemas";
import { useReport } from "../../common/reports";
import { useToast } from "../lib/toast";
import { CloseIcon } from "./icons";
import { Button, ErrorBox, TextArea, cx } from "./ui";

const WHAT: Record<ReportKind, string> = { post: "il post", comment: "il commento", user: "la persona", vote: "l'aura" };

/**
 * Foglio «Segnala» (dalla 2.16.0): motivo, nota facoltativa e invio. Il team la controlla entro 24 ore
 * dalla dashboard admin (lo dicono anche i Termini d'uso).
 * Dalla 2.19.0 anche l'aura data da qualcuno (`kind="vote"`, `targetId` = chi l'ha data, `postId` = il post), con i suoi motivi.
 */
export function ReportSheet({ kind, targetId, postId, name, onClose }: { kind: ReportKind; targetId: string; postId?: string; name?: string; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const report = useReport();
  const toast = useToast();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!reason) return;
    report.mutate(
      { kind, targetId, ...(postId ? { postId } : {}), reason, note: note.trim() },
      {
        onSuccess: (r) => {
          toast({ message: r.created ? "Grazie: la controlliamo entro 24 ore." : "L'avevi già segnalato: la stiamo controllando." });
          onClose();
        },
      },
    );
  }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Segnala ${WHAT[kind]}`} className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center" onClick={onClose}>
      <form
        onSubmit={onSubmit}
        autoComplete="off"
        onClick={(e) => e.stopPropagation()}
        className="pb-safe max-h-[92dvh] w-full max-w-md animate-pop-in overflow-y-auto rounded-t-3xl bg-canvas p-5 sm:rounded-3xl"
      >
        <div className="mb-1 flex items-start justify-between gap-3">
          <h2 className="text-[1.375rem] leading-tight font-extrabold">
            {kind === "user" && name ? `Segnala ${name}` : `Segnala ${WHAT[kind]}${name ? ` di ${name}` : ""}`}
          </h2>
          <button type="button" onClick={onClose} aria-label="Chiudi" className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-fill">
            <CloseIcon className="size-5" />
          </button>
        </div>
        <p className="mb-4 text-base text-muted">
          {kind === "vote"
            ? "Chi è segnalato non saprà che sei tu. Il team controlla entro 24 ore e, se l'aura non è giusta, la toglie."
            : "Chi è segnalato non saprà che sei tu. Il team controlla entro 24 ore e toglie quello che va contro i Termini d'uso."}
        </p>

        <fieldset>
          <legend className="mb-2 text-base font-semibold">Perché?</legend>
          <div className="overflow-hidden rounded-2xl bg-card">
            {REPORT_REASONS_BY_KIND[kind].map((key, i) => (
              <label key={key} className={cx("flex min-h-12 cursor-pointer items-center gap-3 px-4 py-1.5 text-base", i > 0 && "border-t border-line")}>
                <input type="radio" name="reason" value={key} checked={reason === key} onChange={() => setReason(key)} className="size-5 accent-brand" />
                {REPORT_REASONS[key]}
              </label>
            ))}
          </div>
        </fieldset>

        <TextArea
          className="mt-4"
          label="Vuoi aggiungere qualcosa? (facoltativo)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
          counter={note ? `${note.length}/500` : undefined}
          placeholder="Racconta cosa non va"
        />

        {report.error && (
          <div className="mt-3">
            <ErrorBox error={report.error} />
          </div>
        )}
        <Button type="submit" className="mt-4 w-full" disabled={!reason} loading={report.isPending}>
          Invia segnalazione
        </Button>
        <p className="mt-3 text-center text-sm text-muted">
          <Link to="/termini" className="font-semibold text-brand-ink">
            Termini d'uso
          </Link>
        </p>
      </form>
    </div>,
    document.body,
  );
}
