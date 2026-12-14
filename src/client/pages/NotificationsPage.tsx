import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { nameAndOthers } from "../../shared/people";
import type { AppNotification } from "../../shared/types";
import { useMarkRead, useNotifications } from "../api/notifications";
import { Avatar } from "../components/Avatar";
import { LoadMore } from "../components/InfiniteList";
import { EmptyState, ErrorBox, Notice, Page, Spinner, TopBar, cx } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { timeAgo, useNow } from "../lib/time";
import { usePushState } from "../lib/usePushState";
import { UserName } from "../components/Badges";

function describe(n: AppNotification, meId: string) {
  const who = n.actor ? <UserName user={n.actor} /> : "Qualcuno";
  const about = !n.target ? "un amico" : nameAndOthers(n.target.id === meId ? "te" : n.target.displayName, n.othersCount ?? 0);
  switch (n.type) {
    case "post_about_you":
      return { icon: "👀", text: <><b className="font-semibold">{who}</b> ha pubblicato un post su di te. Scopri quanta aura ti ha dato!</> };
    case "vote_needed":
      return { icon: "✨", text: <><b className="font-semibold">{who}</b> ha scritto un post su <b className="font-semibold">{about}</b>: dai la tua aura.</> };
    case "vote_closed":
      return { icon: "🏁", text: <>Votazione chiusa sul post su <b className="font-semibold">{about}</b>: guarda il risultato.</> };
    case "friend_request":
      return { icon: "🤝", text: <><b className="font-semibold">{who}</b> vuole essere tuo amico. Tocca per accettare.</> };
    case "friend_accepted":
      return { icon: "🎉", text: <><b className="font-semibold">{who}</b> ha accettato la tua richiesta: ora vedi i post che lo riguardano e puoi dargli aura.</> };
    case "comment_mention":
      return { icon: "💬", text: <><b className="font-semibold">{who}</b> ti ha citato in un commento.</> };
    case "media_consent":
      return { icon: "📸", text: <><b className="font-semibold">{who}</b> vuole pubblicare un post su di te con foto o video. Tocca per approvare o rifiutare.</> };
  }
}

export function NotificationsPage() {
  const list = useNotifications();
  const mark = useMarkRead();
  const navigate = useNavigate();
  const now = useNow();
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const push = usePushState();
  const me = useCurrentUser();

  // Aprendo la pagina le notifiche diventano lette (e il numero sulla campanella si azzera).
  // Quelle nuove restano evidenziate per tutta la visita, così si vede cosa è arrivato.
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const unreadIds = items.filter((n) => !n.read).map((n) => n.id);
  const unreadKey = unreadIds.join(",");
  const { mutate: markRead } = mark;
  useEffect(() => {
    if (!unreadKey) return;
    const ids = unreadKey.split(",");
    markRead(undefined, { onSuccess: () => setFresh((prev) => new Set([...prev, ...ids])) });
  }, [unreadKey, markRead]);
  const isNew = (n: AppNotification) => !n.read || fresh.has(n.id);

  return (
    <>
      <TopBar
        large
        back
        bell={false}
        title="Notifiche"
      />
      <Page className="pt-0">
        {(push.state === "off" || push.state === "needs-install") && (
          <div className="mb-6">
            <Notice icon={<span className="text-[1.25rem] leading-none">🔔</span>}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="min-w-0 flex-1">Vuoi saperlo anche ad app chiusa?</span>
                {push.state === "off" ? (
                  <button onClick={() => void push.enable()} disabled={push.busy} className="min-h-11 shrink-0 font-semibold text-brand-ink disabled:opacity-60">
                    {push.busy ? "Attivazione…" : "Attiva le notifiche"}
                  </button>
                ) : (
                  <Link to="/impostazioni?tab=notifiche" className="flex min-h-11 shrink-0 items-center font-semibold text-brand-ink">
                    Come fare
                  </Link>
                )}
              </div>
            </Notice>
          </div>
        )}
        {push.error && push.state !== "denied" && (
          <div className="mb-6">
            <ErrorBox error={new Error(push.error)} />
          </div>
        )}
        {list.isPending && (
          <div className="grid place-items-center py-10 text-brand-ink">
            <Spinner />
          </div>
        )}
        {list.isError && <ErrorBox error={list.error} onRetry={() => void list.refetch()} />}
        {list.isSuccess && items.length === 0 && (
          <EmptyState emoji="🔔" title="Nessuna notifica">
            Qui vedrai i post su di te, le foto da approvare, i post sui tuoi amici, chi ti cita nei commenti e le richieste di amicizia.
          </EmptyState>
        )}
        {items.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
            {items.map((n) => {
              const d = describe(n, me.id);
              return (
                <li key={n.id}>
                  <button
                    className="flex min-h-16 w-full items-start gap-3 px-4 py-3 text-left hover:bg-fill/60 active:bg-fill"
                    onClick={() => {
                      if (n.type === "friend_request") navigate("/amici");
                      else if (n.type === "friend_accepted") navigate(n.actor ? `/u/${n.actor.id}` : "/amici");
                      // la menzione sta nei commenti: si apre la pagina del post (dalla 2.18.0)
                      // menzioni e richieste di consenso per le foto (dalla 2.23.0) si aprono nella pagina del post
                      else if ((n.type === "comment_mention" || n.type === "media_consent") && n.postId) navigate(`/p/${n.postId}`);
                      // il post nuovo si guarda nella Home, che scorre fino a lui (dalla 2.7.0; prima la pagina del post)
                      else if (n.postId) navigate(`/?post=${n.postId}`);
                    }}
                  >
                    <span className="relative shrink-0">
                      {n.actor ? (
                        <Avatar user={n.actor} size={44} />
                      ) : n.target ? (
                        <Avatar user={n.target} size={44} />
                      ) : (
                        <span className="grid size-11 place-items-center rounded-full bg-fill text-[1.375rem]">✨</span>
                      )}
                      <span className="absolute -right-1.5 -bottom-1 text-[1rem]">{d.icon}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cx("block text-base leading-snug", isNew(n) && "font-semibold")}>{d.text}</span>
                      <span className="mt-0.5 block text-sm text-muted">
                        {timeAgo(n.createdAt, now)}
                      </span>
                    </span>
                    {isNew(n) && (
                      <span className="mt-2 flex shrink-0 items-center" aria-label="Nuova">
                        <span className="size-2.5 rounded-full bg-brand" />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <LoadMore hasMore={!!list.hasNextPage} loading={list.isFetchingNextPage} onLoad={() => void list.fetchNextPage()} />
      </Page>
    </>
  );
}
