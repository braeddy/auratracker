import type { FriendStatus, UserPublic } from "../../shared/types";
import { useFriendAction } from "../../common/friends";
import { useToast } from "../lib/toast";
import { CloseIcon } from "./icons";
import { cx } from "./ui";

export function FriendAction({ user, status }: { user: UserPublic; status: FriendStatus }) {
  const act = useFriendAction();
  const toast = useToast();
  const busy = act.isPending;
  const run = (action: "add" | "remove", message?: string) =>
    act.mutate({ userId: user.id, action }, { onSuccess: () => message && toast({ message }), onError: (e) => toast({ message: e.message }) });
  const base = "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[0.9375rem] font-semibold transition active:scale-95 disabled:opacity-50";

  if (status === "friends")
    return (
      <button
        disabled={busy}
        className={cx(base, "text-bad-ink active:bg-bad-soft")}
        onClick={() => confirm(`Rimuovere ${user.displayName} dagli amici?`) && run("remove", "Amico rimosso")}
      >
        Rimuovi
      </button>
    );
  if (status === "outgoing")
    return (
      <button disabled={busy} className={cx(base, "bg-ink/[.07] text-muted")} onClick={() => run("remove", "Richiesta annullata")}>
        Inviata · Annulla
      </button>
    );
  if (status === "incoming")
    return (
      <span className="flex shrink-0 gap-1">
        <button disabled={busy} aria-label={`Rifiuta ${user.displayName}`} className={cx(base, "px-3 text-muted active:bg-fill")} onClick={() => run("remove", "Richiesta rifiutata")}>
          <CloseIcon className="size-5" />
        </button>
        <button disabled={busy} className={cx(base, "bg-brand text-white")} onClick={() => run("add", `Ora tu e ${user.displayName.split(" ")[0]} siete amici`)}>
          Accetta
        </button>
      </span>
    );
  return (
    <button disabled={busy} className={cx(base, "bg-brand text-white")} onClick={() => run("add", "Richiesta inviata")}>
      Aggiungi
    </button>
  );
}
