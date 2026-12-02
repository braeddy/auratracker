import { useNavigate } from "react-router";
import type { AppNotification } from "../../shared/types";
import { useMarkRead, useNotifications } from "../api/notifications";
import { Avatar } from "../components/Avatar";
import { LoadMore } from "../components/InfiniteList";
import { EmptyState, ErrorBox, Spinner, TopBar, cx } from "../components/ui";
import { timeAgo, useNow } from "../lib/time";

function describe(n: AppNotification) {
  const who = n.actor?.displayName ?? "Qualcuno";
  switch (n.type) {
    case "post_about_you":
      return { icon: "👀", text: <><b>{who}</b> ha pubblicato un post su di te. Scopri quanta aura rischi!</> };
    case "vote_needed":
      return { icon: "🗳️", text: <><b>{who}</b> ha aperto una votazione: manca il tuo voto.</> };
    case "vote_closed":
      return { icon: "🏁", text: <>Votazione chiusa: guarda il risultato.</> };
  }
}

export function NotificationsPage() {
  const list = useNotifications();
  const mark = useMarkRead();
  const navigate = useNavigate();
  const now = useNow();
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const hasUnread = items.some((n) => !n.read);

  return (
    <>
      <TopBar
        title="Notifiche"
        right={
          hasUnread && (
            <button onClick={() => mark.mutate(undefined)} className="rounded-xl px-3 py-1.5 text-sm font-bold text-aura-400 hover:bg-ink-800">
              Segna tutte lette
            </button>
          )
        }
      />
      <main className="px-safe py-3">
        {list.isPending && (
          <div className="grid place-items-center py-10 text-aura-400">
            <Spinner />
          </div>
        )}
        {list.isError && <ErrorBox error={list.error} onRetry={() => void list.refetch()} />}
        {list.isSuccess && items.length === 0 && <EmptyState emoji="🔔" title="Nessuna notifica">Qui vedrai i post che ti riguardano e le votazioni da fare.</EmptyState>}
        <ul className="space-y-2">
          {items.map((n) => {
            const d = describe(n);
            return (
              <li key={n.id}>
                <button
                  className={cx(
                    "flex w-full items-start gap-3 rounded-2xl p-3 text-left transition active:scale-[0.98]",
                    n.read ? "bg-transparent" : "bg-ink-900 ring-1 ring-aura-500/30",
                  )}
                  onClick={() => {
                    if (!n.read) mark.mutate([n.id]);
                    if (n.group && n.postId) navigate(`/g/${n.group.id}/p/${n.postId}`);
                    else if (n.group) navigate(`/g/${n.group.id}`);
                  }}
                >
                  <span className="relative shrink-0">
                    {n.actor ? <Avatar user={n.actor} size={40} /> : <span className="grid size-10 place-items-center rounded-full bg-ink-800 text-xl">{n.group?.emoji ?? "✨"}</span>}
                    <span className="absolute -right-1 -bottom-1 text-base">{d.icon}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-snug">{d.text}</span>
                    <span className="mt-0.5 block text-xs text-ink-400">
                      {n.group && `${n.group.emoji} ${n.group.name} · `}
                      {timeAgo(n.createdAt, now)}
                    </span>
                  </span>
                  {!n.read && <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-aura-400" aria-label="Non letta" />}
                </button>
              </li>
            );
          })}
        </ul>
        <LoadMore hasMore={!!list.hasNextPage} loading={list.isFetchingNextPage} onLoad={() => void list.fetchNextPage()} />
      </main>
    </>
  );
}
