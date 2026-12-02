import { Link, NavLink, Outlet, useOutletContext, useParams } from "react-router";
import type { GroupDetail } from "../../shared/types";
import { useGroup } from "../api/groups";
import { AuraNumber } from "../components/AuraNumber";
import { FeedIcon, SettingsIcon, TrophyIcon } from "../components/icons";
import { ErrorBox, FullScreenSpinner, TopBar, cx } from "../components/ui";

export function useGroupContext() {
  return useOutletContext<{ group: GroupDetail }>();
}

/** Intestazione del gruppo + schede Feed / Classifica. */
export function GroupLayout() {
  const { groupId = "" } = useParams();
  const group = useGroup(groupId);
  if (group.isPending) return <FullScreenSpinner />;
  if (group.isError)
    return (
      <>
        <TopBar title="Gruppo" back="/" />
        <div className="px-safe py-6">
          <ErrorBox error={group.error} />
        </div>
      </>
    );
  const g = group.data;
  return <Outlet context={{ group: g }} />;
}

export function GroupHeader({ group }: { group: GroupDetail }) {
  const tab = (to: string, label: string, icon: React.ReactNode) => (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cx(
          "flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-bold transition",
          isActive ? "bg-ink-700 text-white" : "text-ink-400",
        )
      }
    >
      {icon}
      {label}
    </NavLink>
  );
  return (
    <>
      <TopBar
        back="/"
        title={
          <span className="flex items-center gap-2">
            <span>{group.emoji}</span>
            <span className="truncate">{group.name}</span>
          </span>
        }
        subtitle={
          <span>
            La tua aura: <AuraNumber value={group.myAura} colored className="text-xs" />
          </span>
        }
        right={
          <Link to={`/g/${group.id}/impostazioni`} aria-label="Impostazioni del gruppo" className="grid size-10 place-items-center rounded-full text-ink-300 hover:bg-ink-800">
            <SettingsIcon />
          </Link>
        }
      />
      <div className="px-safe sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 bg-ink-950/80 py-2 backdrop-blur-xl">
        <nav className="flex gap-1 rounded-2xl bg-ink-900 p-1 ring-1 ring-white/5" aria-label="Sezioni del gruppo">
          {tab(`/g/${group.id}`, "Feed", <FeedIcon className="size-4" />)}
          {tab(`/g/${group.id}/classifica`, "Classifica", <TrophyIcon className="size-4" />)}
        </nav>
      </div>
    </>
  );
}
