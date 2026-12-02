import type { ReactNode } from "react";
import { NavLink, Navigate, Outlet, useLocation } from "react-router";
import { useMe } from "../api/auth";
import { useUnreadCount } from "../api/notifications";
import { InstallBanner } from "./InstallBanner";
import { CurrentUserContext } from "../lib/currentUser";
import { BellIcon, HomeIcon, UserIcon } from "./icons";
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

function Tab({ to, label, icon, badge }: { to: string; label: string; icon: ReactNode; badge?: number }) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      className={({ isActive }) =>
        cx("relative flex flex-1 flex-col items-center gap-0.5 pt-2 pb-1 text-[11px] font-bold transition", isActive ? "text-aura-400" : "text-ink-400")
      }
    >
      <span className="relative">
        {icon}
        {!!badge && (
          <span className="absolute -top-1.5 -right-2.5 min-w-4.5 rounded-full bg-minus px-1 text-center text-[10px] leading-4.5 font-black text-white">
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </span>
      {label}
    </NavLink>
  );
}

export function TabBar() {
  const unread = useUnreadCount().data;
  return (
    <nav
      aria-label="Navigazione principale"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-white/5 bg-ink-950/85 backdrop-blur-xl"
    >
      <div className="mx-auto flex max-w-lg">
        <Tab to="/" label="Home" icon={<HomeIcon />} />
        <Tab to="/notifiche" label="Notifiche" icon={<BellIcon />} badge={unread} />
        <Tab to="/profilo" label="Profilo" icon={<UserIcon />} />
      </div>
    </nav>
  );
}

/** Contenitore delle schermate principali con tab bar in basso. */
export function AppShell() {
  return (
    <div className="mx-auto min-h-dvh max-w-lg pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
      <Outlet />
      <InstallBanner />
      <TabBar />
    </div>
  );
}
