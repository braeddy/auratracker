import type { ReactNode, SVGProps } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router";
import { useMe } from "../api/auth";
import { useFriends } from "../api/friends";
import { useGroup } from "../api/groups";
import { useUnreadCount } from "../api/notifications";
import { CurrentUserContext, useCurrentUser } from "../lib/currentUser";
import { ToastProvider } from "../lib/toast";
import { Avatar } from "./Avatar";
import { BellIcon, FeedIcon, HomeIcon, PlusIcon, TrophyIcon, UserIcon, UsersIcon } from "./icons";
import { InstallBanner } from "./InstallBanner";
import { UpdateBanner } from "./UpdateBanner";
import { Wordmark } from "./Wordmark";
import { cx, ErrorBox, FullScreenSpinner } from "./ui";

/** Protegge le rotte: senza sessione rimanda al login con ?next=. */
export function RequireAuth() {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) return <FullScreenSpinner />;
  if (me.isError)
    return (
      <div className="p-6">
        <ErrorBox error={me.error} onRetry={() => void me.refetch()} />
      </div>
    );
  if (!me.data) {
    const next = location.pathname + location.search;
    return <Navigate to={next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return (
    <CurrentUserContext.Provider value={me.data}>
      <Outlet />
    </CurrentUserContext.Provider>
  );
}

/** Solo per ospiti: chi è già loggato va alla destinazione. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) return <FullScreenSpinner />;
  if (me.data) {
    const next = new URLSearchParams(location.search).get("next");
    return <Navigate to={next && next.startsWith("/") && !next.startsWith("//") ? next : "/"} replace />;
  }
  return <>{children}</>;
}

type NavItem = { to: string; label: string; Icon: (p: SVGProps<SVGSVGElement>) => ReactNode; badge?: number; badgeLabel?: string };

/**
 * Navigazione coerente con il contesto:
 * - fuori dai gruppi: Gruppi · Notifiche · Profilo
 * - dentro un gruppo: Feed · Classifica · Membri (si esce con la freccia in alto «Gruppi»)
 * Il «+» è sempre «Nuovo post»: dentro un gruppo pubblica lì, fuori chiede in quale gruppo.
 */
function useNavContext(pathname: string, unread?: number, friendRequests?: number) {
  const g = /^\/g\/([^/]+)(\/[^/]+)?/.exec(pathname);
  if (g) {
    const id = g[1]!;
    const sub = g[2] ?? "";
    const items: NavItem[] = [
      { to: `/g/${id}`, label: "Feed", Icon: FeedIcon },
      { to: `/g/${id}/classifica`, label: "Classifica", Icon: TrophyIcon },
      { to: `/g/${id}/membri`, label: "Membri", Icon: UsersIcon },
    ];
    const active = sub === "/classifica" || sub === "/m" ? 1 : sub === "/membri" ? 2 : 0;
    return { kind: "group" as const, groupId: id, items, active, plus: `/g/${id}/nuovo` };
  }
  const items: NavItem[] = [
    { to: "/", label: "Gruppi", Icon: HomeIcon },
    { to: "/amici", label: "Amici", Icon: UsersIcon, badge: friendRequests, badgeLabel: "richieste di amicizia" },
    { to: "/notifiche", label: "Notifiche", Icon: BellIcon, badge: unread },
    { to: "/profilo", label: "Profilo", Icon: UserIcon },
  ];
  const active = pathname.startsWith("/amici")
    ? 1
    : pathname.startsWith("/notifiche")
      ? 2
      : pathname.startsWith("/profilo") || pathname.startsWith("/impostazioni")
        ? 3
        : 0;
  return { kind: "main" as const, groupId: null, items, active, plus: "/nuovo" };
}

export function Badge({ n, label = "non lette" }: { n?: number; label?: string }) {
  if (!n) return null;
  return (
    <span className="absolute -top-1 -right-2.5 min-w-5 rounded-full bg-bad px-1 text-center text-[11px] leading-5 font-bold text-white" aria-label={`${n} ${label}`}>
      {n > 9 ? "9+" : n}
    </span>
  );
}

/** Nelle pagine di scrittura la capsula sparisce: l'azione è «Pubblica» in alto (una sola per schermata). */
const isComposer = (path: string) => /\/nuovo$/.test(path) || path === "/gruppi/nuovo";

/** Telefono: capsula di vetro in basso con la goccia che scivola, e il cerchio «+» staccato a destra. */
function TabBar() {
  const unread = useUnreadCount().data;
  const requests = useFriends().data?.incoming.length;
  const { pathname } = useLocation();
  const nav = useNavContext(pathname, unread, requests);
  if (isComposer(pathname)) return null;
  return (
    <>
      <div aria-hidden className="edge-bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 h-[calc(64px+var(--tabbar-bottom)+1rem)] lg:hidden" />
      <nav
        aria-label={nav.kind === "group" ? "Sezioni del gruppo" : "Navigazione principale"}
        className="fixed inset-x-0 bottom-(--tabbar-bottom) z-30 mx-auto flex max-w-xl items-center gap-2 px-3 lg:hidden"
      >
        {/* key: cambiando contesto la capsula si ridisegna con una dissolvenza, così si nota che le voci sono cambiate */}
        <ul key={nav.kind} className="glass-strong relative flex h-[64px] min-w-0 flex-1 animate-fade-in items-center rounded-full px-1">
          <span
            aria-hidden
            className="absolute top-1 left-1 h-[56px] rounded-full bg-ink/[.08] shadow-[inset_0_1px_0_var(--glass-edge)] transition-transform duration-500 ease-spring"
            style={{ width: `calc((100% - 8px) / ${nav.items.length})`, transform: `translateX(${nav.active * 100}%)` }}
          />
          {nav.items.map(({ to, label, Icon, badge, badgeLabel }, i) => (
            <li key={to} className="relative flex-1">
              <NavLink
                to={to}
                replace={nav.kind === "group"}
                aria-current={i === nav.active ? "page" : undefined}
                className={cx(
                  "flex h-[56px] flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold tracking-[-0.01em]",
                  i === nav.active ? "text-brand-ink" : "text-ink/75",
                )}
              >
                <span className="relative">
                  <Icon className="size-6" strokeWidth={i === nav.active ? 2.4 : 1.9} />
                  <Badge n={badge} label={badgeLabel} />
                </span>
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
        <Link
          to={nav.plus}
          aria-label={nav.kind === "group" ? "Nuovo post in questo gruppo" : "Nuovo post"}
          className="glass-tint grid size-[64px] shrink-0 place-items-center rounded-full transition-transform duration-300 ease-spring active:scale-90"
        >
          <PlusIcon className="size-7" strokeWidth={2.6} />
        </Link>
      </nav>
    </>
  );
}

function SideLink({ item, active }: { item: NavItem; active: boolean }) {
  const { to, label, Icon, badge, badgeLabel } = item;
  return (
    <NavLink
      to={to}
      aria-current={active ? "page" : undefined}
      className={cx("flex h-12 items-center gap-3 rounded-full px-4 font-semibold", active ? "bg-ink/[.07] text-brand-ink" : "hover:bg-ink/[.05]")}
    >
      <span className="relative">
        <Icon className="size-5" strokeWidth={active ? 2.4 : 2.2} />
        <Badge n={badge} label={badgeLabel} />
      </span>
      {label}
    </NavLink>
  );
}

/** Computer: pannello di vetro a sinistra, con la navigazione generale e (se sei in un gruppo) le sue sezioni. */
function Sidebar() {
  const me = useCurrentUser();
  const unread = useUnreadCount().data;
  const requests = useFriends().data?.incoming.length;
  const { pathname } = useLocation();
  const nav = useNavContext(pathname, unread, requests);
  const main = useNavContext("/", unread, requests);
  const group = useGroup(nav.groupId ?? "", { enabled: !!nav.groupId });
  // Dentro un gruppo è attiva la sua sezione, non una voce generale.
  const mainActive = nav.kind === "main" ? nav.active : -1;
  return (
    <aside className="glass fixed inset-y-3 left-3 z-30 hidden w-60 flex-col overflow-y-auto rounded-3xl px-3 py-5 lg:flex">
      <Wordmark className="px-4 text-[1.875rem]" />
      <Link to={nav.plus} className="glass-tint mt-6 flex h-12 items-center justify-center gap-2 rounded-full font-semibold active:scale-[.97]">
        <PlusIcon className="size-5" strokeWidth={2.6} /> Nuovo post
      </Link>
      <nav aria-label="Navigazione principale" className="mt-4 space-y-1">
        {main.items.map((item, i) => (
          <SideLink key={item.to} item={item} active={i === mainActive} />
        ))}
      </nav>
      {nav.kind === "group" && (
        <nav aria-label="Sezioni del gruppo" className="mt-6 space-y-1">
          <p className="mb-1 truncate px-4 text-sm font-semibold text-muted">{group.data ? `${group.data.emoji} ${group.data.name}` : "Gruppo"}</p>
          {nav.items.map((item, i) => (
            <SideLink key={item.to} item={item} active={i === nav.active} />
          ))}
        </nav>
      )}
      <Link to="/profilo" className="mt-auto flex items-center gap-3 rounded-full p-2 hover:bg-ink/[.05]">
        <Avatar user={me} size={40} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{me.displayName}</span>
          <span className="block truncate text-sm text-muted">@{me.username}</span>
        </span>
      </Link>
    </aside>
  );
}

/** Contenitore delle schermate principali. */
export function AppShell() {
  const { pathname } = useLocation();
  return (
    <ToastProvider>
      <Sidebar />
      <div className={cx("flex min-h-dvh flex-col lg:pb-6 lg:pl-66", isComposer(pathname) ? "pb-safe" : "pb-(--tabbar-space)")}>
        <Outlet />
      </div>
      <InstallBanner />
      <UpdateBanner />
      <TabBar />
    </ToastProvider>
  );
}
