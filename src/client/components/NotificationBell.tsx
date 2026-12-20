import { Link } from "react-router";
import { useUnreadCount } from "../../common/notifications";
import { BellIcon } from "./icons";

/** Campanella in alto a destra: apre le notifiche, con il numero rosso di quelle non lette. */
export function NotificationBell() {
  const unread = useUnreadCount().data ?? 0;
  return (
    <Link
      to="/notifiche"
      aria-label={unread ? `Notifiche, ${unread} non lette` : "Notifiche"}
      className="glass relative grid size-11 shrink-0 place-items-center rounded-full text-ink transition-transform duration-300 ease-spring active:scale-90"
    >
      <BellIcon className="size-5" />
      {unread > 0 && (
        <span
          aria-hidden
          className="absolute -top-1 -right-1 min-w-5 animate-pop-in rounded-full bg-bad px-1 text-center text-[11px] leading-5 font-bold text-white ring-2 ring-canvas"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
