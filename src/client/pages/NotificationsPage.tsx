import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { formatFull } from "../../shared/aura";
import { groupByPeriod } from "../../shared/notifications";
import { nameAndOthers } from "../../shared/people";
import type { AppNotification } from "../../shared/types";
import { useFriendAction } from "../../common/friends";
import { useMarkRead, useNotificationTodo, useNotifications } from "../../common/notifications";
import { Avatar } from "../components/Avatar";
import { LoadMore } from "../components/InfiniteList";
import { Button, EmptyState, ErrorBox, Notice, Page, Section, Spinner, TopBar, cx } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { timeAgo, useNow } from "../lib/time";
import { usePushState } from "../lib/usePushState";
import { UserName } from "../components/Badges";

const B = ({ children }: { children: ReactNode }) => <b className="font-semibold">{children}</b>;

/** Testo di una riga di «Attività»: corto, e per quelle già gestite dice com'è finita (dalla 2.30.0). */
function describe(n: AppNotification, meId: string) {
  const who = n.actor ? <UserName user={n.actor} /> : "Qualcuno";
  const about = !n.target ? "un amico" : nameAndOthers(n.target.id === meId ? "te" : n.target.displayName, n.othersCount ?? 0);
  switch (n.type) {
    case "post_about_you":
      return { icon: "👀", text: <><B>{who}</B> ha scritto un post su di te.</> };
    case "vote_needed":
      if (n.outcome === "voted" && n.myAura) {
        const positive = !n.myAura.startsWith("-");
        return {
          icon: "✨",
          text: (
            <>
              Hai dato <b className={cx("font-semibold tabular-nums", positive ? "text-good-ink" : "text-bad-ink")}>{formatFull(n.myAura, true)}</b> al post
              su <B>{about}</B>.
            </>
          ),
        };
      }
      return { icon: "✨", text: <><B>{who}</B> ha scritto un post su <B>{about}</B>.</> };
    case "vote_closed":
      return { icon: "🏁", text: <>Votazione chiusa sul post su <B>{about}</B>: guarda il risultato.</> };
    case "friend_request":
      return { icon: "🤝", text: <><B>{who}</B> ti ha chiesto l'amicizia.</> };
    case "friend_accepted":
      return { icon: "🎉", text: <><B>{who}</B> ha accettato la tua richiesta.</> };
    case "comment_mention":
      return { icon: "💬", text: <><B>{who}</B> ti ha citato in un commento.</> };
    case "comment_like":
      return { icon: "❤️", text: <>A <B>{who}</B> piace il tuo commento.</> };
    case "media_consent":
      if (n.outcome === "approved") return { icon: "📸", text: <>Hai approvato le foto di <B>{who}</B>.</> };
      if (n.outcome === "rejected") return { icon: "📸", text: <>Hai rifiutato le foto di <B>{who}</B>.</> };
      if (n.outcome === "expired") return { icon: "📸", text: <>Le foto di <B>{who}</B> non sono uscite: nessuna risposta in 7 giorni.</> };
      return { icon: "📸", text: <><B>{who}</B> ha chiesto di pubblicare foto su di te.</> };
    default:
      // un tipo nuovo che questa versione non conosce ancora
      return { icon: "🔔", text: <>Novità da <B>{who}</B>.</> };
  }
}

/** Dove porta il tocco su una notifica. */
function linkOf(n: AppNotification) {
  if (n.type === "friend_request") return "/amici";
  if (n.type === "friend_accepted") return n.actor ? `/u/${n.actor.id}` : "/amici";
  // menzioni (dalla 2.18.0), «mi piace» ai commenti (dalla 2.30.0) e consensi per le foto (dalla 2.23.0) si aprono nella pagina del post
  if ((n.type === "comment_mention" || n.type === "comment_like" || n.type === "media_consent") && n.postId) return `/p/${n.postId}`;
  // il post nuovo si guarda nella Home, che scorre fino a lui (dalla 2.7.0)
  if (n.postId) return `/?post=${n.postId}`;
  return null;
}

function NotifAvatar({ n, icon }: { n: AppNotification; icon: string }) {
  return (
    <span className="relative shrink-0">
      {n.actor ? (
        <Avatar user={n.actor} size={44} />
      ) : n.target ? (
        <Avatar user={n.target} size={44} />
      ) : (
        <span className="grid size-11 place-items-center rounded-full bg-fill text-[1.375rem]">✨</span>
      )}
      <span className="absolute -right-1.5 -bottom-1 text-[1rem]">{icon}</span>
    </span>
  );
}

/** Una voce di «Da fare»: cosa ti chiedono e il pulsante per farlo subito. */
function TodoRow({ n, meId }: { n: AppNotification; meId: string }) {
  const navigate = useNavigate();
  const friend = useFriendAction();
  const now = useNow();
  const who = n.actor ? <UserName user={n.actor} /> : "Qualcuno";
  const about = !n.target ? "un amico" : nameAndOthers(n.target.id === meId ? "te" : n.target.displayName, n.othersCount ?? 0);
  const link = linkOf(n);
  const [icon, text] =
    n.type === "friend_request"
      ? ["🤝", <><B>{who}</B> vuole essere tuo amico.</>]
      : n.type === "media_consent"
        ? ["📸", <><B>{who}</B> vuole pubblicare foto su di te.</>]
        : ["✨", <>Post di <B>{who}</B> su <B>{about}</B>.</>];
  const answer = (action: "add" | "remove") => n.actor && friend.mutate({ userId: n.actor.id, action });

  const time = <span className="mt-0.5 block text-sm text-muted">{timeAgo(n.createdAt, now)}</span>;

  // Richiesta d'amicizia: si risponde da qui, con i due pulsanti sotto il testo
  if (n.type === "friend_request") {
    return (
      <li className="flex items-start gap-3 px-4 py-3">
        <button className="shrink-0" onClick={() => link && navigate(link)} aria-label="Apri gli amici">
          <NotifAvatar n={n} icon={icon} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-base leading-snug">{text}</p>
          {time}
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="secondary" className="flex-1" disabled={friend.isPending} onClick={() => answer("remove")}>
              Rifiuta
            </Button>
            <Button size="sm" className="flex-1" loading={friend.isPending && friend.variables?.action === "add"} disabled={friend.isPending} onClick={() => answer("add")}>
              Accetta
            </Button>
          </div>
        </div>
      </li>
    );
  }

  // Foto e aura: le foto si guardano prima di decidere, l'aura si dà dal post
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => link && navigate(link)}>
        <NotifAvatar n={n} icon={icon} />
        <span className="min-w-0 flex-1">
          <span className="block text-base leading-snug">{text}</span>
          {time}
        </span>
      </button>
      <Button size="sm" className="shrink-0" onClick={() => link && navigate(link)}>
        {n.type === "media_consent" ? "Guarda" : "Dai aura"}
      </Button>
    </li>
  );
}

export function NotificationsPage() {
  const list = useNotifications();
  const mark = useMarkRead();
  const navigate = useNavigate();
  const now = useNow();
  const all = list.data?.pages.flatMap((p) => p.items) ?? [];
  // Quello che aspetta una risposta sta in «Da fare»: in «Attività» resta solo il resto (dalla 2.30.0)
  const todo = useNotificationTodo();
  const todoItems = todo.data ?? [];
  const items = all.filter((n) => !n.todo);
  const push = usePushState();
  const me = useCurrentUser();

  // Aprendo la pagina le notifiche diventano lette (e il numero sulla campanella si azzera).
  // Quelle nuove restano evidenziate per tutta la visita, così si vede cosa è arrivato.
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const unreadIds = all.filter((n) => !n.read).map((n) => n.id);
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
                  <Link to="/impostazioni/notifiche" className="flex min-h-11 shrink-0 items-center font-semibold text-brand-ink">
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
        {list.isSuccess && todo.isFetched && items.length === 0 && todoItems.length === 0 && (
          <EmptyState emoji="🔔" title="Nessuna notifica">
            Qui vedrai i post su di te, le foto da approvare, i post sui tuoi amici, chi ti cita nei commenti e le richieste di amicizia.
          </EmptyState>
        )}
        {todoItems.length > 0 && (
          <Section
            title={
              <span className="flex items-center gap-2">
                Da fare
                <span className="grid h-6 min-w-6 place-items-center rounded-full bg-brand px-1.5 text-sm font-bold text-white tabular-nums">{todoItems.length}</span>
              </span>
            }
          >
            <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
              {todoItems.map((n) => (
                <TodoRow key={n.id} n={n} meId={me.id} />
              ))}
            </ul>
          </Section>
        )}
        {groupByPeriod(items, now).map((g) => (
          <Section key={g.period} title={g.period}>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
              {g.items.map((n) => {
                const d = describe(n, me.id);
                const link = linkOf(n);
                return (
                  <li key={n.id}>
                    <button
                      className="flex min-h-16 w-full items-start gap-3 px-4 py-3 text-left hover:bg-fill/60 active:bg-fill"
                      onClick={() => link && navigate(link)}
                    >
                      <NotifAvatar n={n} icon={d.icon} />
                      <span className="min-w-0 flex-1">
                        <span className={cx("block text-base leading-snug", isNew(n) && "font-semibold")}>{d.text}</span>
                        <span className="mt-0.5 block text-sm text-muted">{timeAgo(n.createdAt, now)}</span>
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
          </Section>
        ))}
        <LoadMore hasMore={!!list.hasNextPage} loading={list.isFetchingNextPage} onLoad={() => void list.fetchNextPage()} />
      </Page>
    </>
  );
}
