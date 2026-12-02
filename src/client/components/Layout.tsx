import type { ReactNode } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router";
import { useMe } from "../api/auth";
import { useUnreadCount } from "../api/notifications";
import { CurrentUserContext, useCurrentUser } from "../lib/currentUser";
import { ToastProvider } from "../lib/toast";
import { Avatar } from "./Avatar";
import { BellIcon, HomeIcon, PlusIcon, UserIcon } from "./icons";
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

const SECTIONS = [
  { to: "/", label: "Home", Icon: HomeIcon },
  { to: "/notifiche", label: "Notifiche", Icon: BellIcon },
  { to: "/profilo", label: "Profilo", Icon: UserIcon },
] as const;

function activeSection(path: string) {
  if (path.startsWith("/notifiche")) return 1;
  if (path.startsWith("/profilo") || path.startsWith("/impostazioni")) return 2;
  return 0;
}

/** Dove porta il «+»: nel gruppo aperto, oppure alla scelta del gruppo. */
function newPostLink(path: string) {
  const m = /^\/g\/([^/]+)/.exec(path);
  return m ? `/g/${m[1]}/nuovo` : "/nuovo";
}

function Badge({ n }: { n?: number }) {
  if (!n) return null;
  return (
    <span className="absolute -top-1 -right-2.5 min-w-5 rounded-full bg-bad px-1 text-center text-[11px] leading-5 font-bold text-white" aria-label={`${n} non lette`}>
      {n > 9 ? "9+" : n}
    </span>
  );
}

/** Telefono: capsula di vetro in basso con la goccia che scivola, e il cerchio «+» staccato a destra. */
/** Nelle pagine di scrittura la capsula sparisce: l'azione è «Pubblica» in alto (una sola per schermata). */
const isComposer = (path: string) => /\/nuovo$/.test(path) || path === "/gruppi/nuovo";

function TabBar() {
  const unread = useUnreadCount().data;
  const { pathname } = useLocation();
  const active = activeSection(pathname);
  if (isComposer(pathname)) return null;
  return (
    <>
      <div aria-hidden className="edge-bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 h-[calc(64px+var(--tabbar-bottom)+1rem)] lg:hidden" />
      <nav aria-label="Navigazione principale" className="fixed inset-x-0 bottom-(--tabbar-bottom) z-30 mx-auto flex max-w-xl items-center gap-2 px-3 lg:hidden">
        <ul className="glass-strong relative flex h-[64px] min-w-0 flex-1 items-center rounded-full px-1">
          <span
            aria-hidden
            className="absolute top-1 left-1 h-[56px] rounded-full bg-ink/[.08] shadow-[inset_0_1px_0_var(--glass-edge)] transition-transform duration-500 ease-spring"
            style={{ width: `calc((100% - 8px) / ${SECTIONS.length})`, transform: `translateX(${active * 100}%)` }}
          />
          {SECTIONS.map(({ to, label, Icon }, i) => (
            <li key={to} className="relative flex-1">
              <NavLink
                to={to}
                aria-current={i === active ? "page" : undefined}
                className={cx(
                  "flex h-[56px] flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold tracking-[-0.01em]",
                  i === active ? "text-brand-ink" : "text-ink/75",
                )}
              >
                <span className="relative">
                  <Icon className="size-6" strokeWidth={i === active ? 2.4 : 1.9} />
                  {to === "/notifiche" && <Badge n={unread} />}
                </span>
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
        <Link
          to={newPostLink(pathname)}
          aria-label="Nuovo post"
          className="glass-tint grid size-[64px] shrink-0 place-items-center rounded-full transition-transform duration-300 ease-spring active:scale-90"
        >
          <PlusIcon className="size-7" strokeWidth={2.6} />
        </Link>
      </nav>
    </>
  );
}

/** Computer: pannello di vetro a sinistra. */
function Sidebar() {
  const me = useCurrentUser();
  const unread = useUnreadCount().data;
  const { pathname } = useLocation();
  const active = activeSection(pathname);
  return (
    <aside className="glass fixed inset-y-3 left-3 z-30 hidden w-60 flex-col overflow-y-auto rounded-3xl px-3 py-5 lg:flex">
      <Wordmark className="px-4 text-[1.875rem]" />
      <Link to={newPostLink(pathname)} className="glass-tint mt-6 flex h-12 items-center justify-center gap-2 rounded-full font-semibold active:scale-[.97]">
        <PlusIcon className="size-5" strokeWidth={2.6} /> Nuovo post
      </Link>
      <nav aria-label="Navigazione principale" className="mt-4 space-y-1">
        {SECTIONS.map(({ to, label, Icon }, i) => (
          <NavLink
            key={to}
            to={to}
            aria-current={i === active ? "page" : undefined}
            className={cx("flex h-12 items-center gap-3 rounded-full px-4 font-semibold", i === active ? "bg-ink/[.07] text-brand-ink" : "hover:bg-ink/[.05]")}
          >
            <span className="relative">
              <Icon className="size-5" strokeWidth={i === active ? 2.4 : 2.2} />
              {to === "/notifiche" && <Badge n={unread} />}
            </span>
            {label}
          </NavLink>
        ))}
      </nav>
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
