import { Link, useParams } from "react-router";
import type { InviteInfo } from "../../shared/types";
import { useInvite } from "../../common/invites";
import { useMe } from "../api/auth";
import { Avatar } from "../components/Avatar";
import { UserName } from "../components/Badges";
import { FriendAction } from "../components/FriendAction";
import { buttonClass, cx, ErrorBox, FullScreenSpinner } from "../components/ui";
import { ToastProvider } from "../lib/toast";
import { AuthFrame } from "./AuthPages";

const HINT: Record<NonNullable<InviteInfo["friendship"]> | "guest", string> = {
  guest: "Crea il tuo account per aggiungerti agli amici e iniziare a darvi aura.",
  none: "Aggiungi questa persona: quando accetta, potete darvi aura.",
  incoming: "Ti ha già mandato una richiesta di amicizia.",
  outgoing: "Richiesta inviata: ora manca solo il suo sì.",
  friends: "Siete già amici.",
  self: "È il tuo link d'invito: mandalo a chi vuoi aggiungere.",
};

/** Il link d'invito auratracker.it/i/<codice> (dalla 2.36.0): pubblico, con o senza sessione. */
export function InvitePage() {
  const { code = "" } = useParams();
  const me = useMe();
  const viewer = me.data?.id ?? null;
  const invite = useInvite(code, viewer, !me.isPending);
  if (invite.isPending) return <FullScreenSpinner />;
  const next = `?next=${encodeURIComponent(`/i/${code}`)}`;
  const data = invite.data;
  return (
    <ToastProvider>
      <AuthFrame title="Invito" subtitle="Il gioco dell'aura tra amici.">
        {!data ? (
          <ErrorBox error={invite.error} onRetry={() => void invite.refetch()} />
        ) : (
          <section className="flex flex-col items-center rounded-2xl bg-card px-4 py-6 text-center">
            <Avatar user={data.user} size={88} />
            <p className="mt-3 text-xl font-bold break-words"><UserName user={data.user} /></p>
            <p className="text-muted">@{data.user.username}</p>
            {data.friendship === null && <p className="mt-3 font-semibold">ti ha invitato su AuraTracker</p>}
            <p className="mt-3 max-w-xs text-muted">{HINT[data.friendship ?? "guest"]}</p>
            {data.friendship && data.friendship !== "self" && data.friendship !== "friends" && (
              <div className="mt-4">
                <FriendAction user={data.user} status={data.friendship} />
              </div>
            )}
          </section>
        )}
        <div className="mt-4 space-y-2">
          {viewer ? (
            <Link to="/" className={cx(buttonClass("secondary"), "w-full")}>Vai alla Home</Link>
          ) : (
            <>
              <Link to={`/registrati${data ? next : ""}`} className={cx(buttonClass("primary"), "w-full")}>Crea il tuo account</Link>
              <Link to={`/login${data ? next : ""}`} className={cx(buttonClass("secondary"), "w-full")}>Ho già un account</Link>
            </>
          )}
        </div>
      </AuthFrame>
    </ToastProvider>
  );
}
