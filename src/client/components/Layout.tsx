import { useEffect, type MouseEvent, type ReactNode, type SVGProps } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router";
import { useMe } from "../api/auth";
import { useFriends } from "../api/friends";
import { summaryKey } from "../api/posts";
import { CurrentUserContext, useCurrentUser } from "../lib/currentUser";
import { syncPush } from "../lib/push";
import { LandingPage } from "../pages/LandingPage";
import { ToastProvider } from "../lib/toast";
import { HOME_REFRESH_EVENT } from "../lib/usePullToRefresh";
import { Avatar } from "./Avatar";
import { HomeIcon, PlusIcon, TrophyIcon, UserIcon, UsersIcon } from "./icons";
import { InstallBanner } from "./InstallBanner";
import { UpdateBanner } from "./UpdateBanner";
import { Wordmark } from "./Wordmark";
import { cx, ErrorBox, FullScreenSpinner } from "./ui";
import { TutorialHost } from "./Tutorial";
import { UserName } from "./Badges";

/** Protegge le rotte: senza sessione rimanda al login con ?next=. */
export function RequireAuth() {
  const me = useMe();
  const location = useLocation();
  const loggedIn = !!me.data;
  // dalla 2.12.1: a ogni apertura riallinea l'abbonamento alle push (vedi syncPush)
  useEffect(() => {
    if (loggedIn) void syncPush();
  }, [loggedIn]);
  if (me.isPending) return <FullScreenSpinner />;
  if (me.isError)
    return (
      <div className="p-6">
        <ErrorBox error={me.error} onRetry={() => void me.refetch()} />
      </div>
    );
  if (!me.data) {
    const next = location.pathname + location.search;
    // Sull'indirizzo base gli ospiti vedono la presentazione; dall'app installata si va dritti al login.
    if (location.pathname === "/" && !matchMedia("(display-mode: standalone)").matches) return <LandingPage />;
    return <Navigate to={next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return (
    <CurrentUserContext.Provider value={me.data}>
      <Outlet />
      <TutorialHost />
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
 * Una sola navigazione, uguale ovunque: Home · Amici · Classifica · Profilo, più il «+» per un nuovo post.
 * Le notifiche stanno nella campanella in alto a destra. Dalla 2.0.0 «Classifica» prende il posto dei gruppi.
 */
function useNav(pathname: string, friendRequests?: number) {
  const items: NavItem[] = [
    { to: "/", label: "Home", Icon: HomeIcon },
    { to: "/amici", label: "Amici", Icon: UsersIcon, badge: friendRequests, badgeLabel: "richieste di amicizia" },
    { to: "/classifica", label: "Classifica", Icon: TrophyIcon },
    { to: "/profilo", label: "Profilo", Icon: UserIcon },
  ];
  const active =
    pathname.startsWith("/amici")
      ? 1
      : pathname.startsWith("/classifica")
        ? 2
        : pathname.startsWith("/profilo") || pathname.startsWith("/impostazioni")
          ? 3
          : pathname === "/"
            ? 0
            : -1;
  return { items, active };
}

/**
 * Toccando «Home» si torna in cima e il feed si ricarica (anche se sei già nella Home).
 * Da un'altra pagina il link porta comunque alla Home, già in alto.
 * Dalla 2.27.0 lo stesso per Amici, Classifica e Profilo: toccando la scheda in cui sei già
 * la pagina torna in cima e i suoi dati si ricaricano.
 */
function useTabTap() {
  const qc = useQueryClient();
  return (e: MouseEvent, to: string) => {
    const here = location.pathname === to;
    if (to !== "/") {
      if (!here) return;
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
      void qc.refetchQueries({ type: "active" });
      return;
    }
    window.scrollTo({ top: 0, behavior: window.scrollY > 0 && here ? "smooth" : "auto" });
    if (here) {
      // già nella Home: aggiorna con la stessa rotellina del «tira giù» (la ascolta usePullToRefresh)
      e.preventDefault();
      window.dispatchEvent(new Event(HOME_REFRESH_EVENT));
      return;
    }
    void qc.invalidateQueries({ queryKey: ["feed", "all"] });
    void qc.invalidateQueries({ queryKey: summaryKey });
  };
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
const isComposer = (path: string) => path === "/nuovo";

/** Telefono: capsula di vetro in basso con la goccia che scivola, e il cerchio «+» staccato a destra. */
function TabBar() {
  const requests = useFriends().data?.incoming.length;
  const { pathname } = useLocation();
  const nav = useNav(pathname, requests);
  const onTabTap = useTabTap();
  if (isComposer(pathname)) return null;
  return (
    <>
      <div aria-hidden className="edge-bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 h-[calc(64px+var(--tabbar-bottom)+1rem)] lg:hidden" />
      <nav
        aria-label="Navigazione principale"
        className="fixed inset-x-0 bottom-(--tabbar-bottom) z-30 mx-auto flex max-w-xl items-center gap-2 px-3 lg:hidden"
      >
        <ul className="glass-strong relative flex h-[64px] min-w-0 flex-1 animate-fade-in items-center rounded-full px-1">
          {nav.active >= 0 && (
            <span
              aria-hidden
              className="absolute top-1 left-1 h-[56px] rounded-full bg-ink/[.08] shadow-[inset_0_1px_0_var(--glass-edge)] transition-transform duration-500 ease-spring"
              style={{ width: `calc((100% - 8px) / ${nav.items.length})`, transform: `translateX(${nav.active * 100}%)` }}
            />
          )}
          {nav.items.map(({ to, label, Icon, badge, badgeLabel }, i) => (
            <li key={to} className="relative flex-1">
              <NavLink
                to={to}
                onClick={(e) => onTabTap(e, to)}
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
          to="/nuovo"
          aria-label="Nuovo post"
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
  const onTabTap = useTabTap();
  return (
    <NavLink
      to={to}
      onClick={(e) => onTabTap(e, to)}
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

/** Computer: pannello di vetro a sinistra, con la stessa navigazione. */
function Sidebar() {
  const me = useCurrentUser();
  const requests = useFriends().data?.incoming.length;
  const { pathname } = useLocation();
  const nav = useNav(pathname, requests);
  return (
    <aside className="glass fixed inset-y-3 left-3 z-30 hidden w-60 flex-col overflow-y-auto rounded-3xl px-3 py-5 lg:flex">
      <Wordmark className="px-4 text-[1.875rem]" />
      <Link to="/nuovo" className="glass-tint mt-6 flex h-12 items-center justify-center gap-2 rounded-full font-semibold active:scale-[.97]">
        <PlusIcon className="size-5" strokeWidth={2.6} /> Nuovo post
      </Link>
      <nav aria-label="Navigazione principale" className="mt-4 space-y-1">
        {nav.items.map((item, i) => (
          <SideLink key={item.to} item={item} active={i === nav.active} />
        ))}
      </nav>
      <Link to="/profilo" className="mt-auto flex items-center gap-3 rounded-full p-2 hover:bg-ink/[.05]">
        <Avatar user={me} size={40} />
        <span className="min-w-0">
          <span className="block truncate font-semibold"><UserName user={me} /></span>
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
