import { Link, NavLink, Outlet, useOutletContext, useParams } from "react-router";
import type { GroupDetail } from "../../shared/types";
import { useGroup } from "../api/groups";
import { BackIcon } from "../components/icons";
import { ErrorBox, FullScreenSpinner, Page, TopBar, cx } from "../components/ui";

export function useGroupContext() {
  return useOutletContext<{ group: GroupDetail }>();
}

export function GroupLayout() {
  const { groupId = "" } = useParams();
  const group = useGroup(groupId);
  if (group.isPending) return <FullScreenSpinner />;
  if (group.isError)
    return (
      <>
        <TopBar title="Gruppo" back="/gruppi" />
        <Page>
          <ErrorBox error={group.error} />
        </Page>
      </>
    );
  return <Outlet context={{ group: group.data }} />;
}

/**
 * Intestazione del gruppo: titolo grande, freccia verso tutti i gruppi e le due sezioni (Classifica, Membri).
 * Nel gruppo non ci sono post: i post sono degli amici, il gruppo serve per confrontare l'aura.
 */
export function GroupHeader({ group }: { group: GroupDetail }) {
  const tabs = [
    { to: `/g/${group.id}`, label: "Classifica", end: true },
    { to: `/g/${group.id}/membri`, label: "Membri e inviti", end: false },
  ];
  return (
    <>
      <TopBar
        large
        title={`${group.emoji} ${group.name}`}
        subtitle={`${group.memberCount} ${group.memberCount === 1 ? "membro" : "membri"}`}
        left={
          <Link
            to="/gruppi"
            aria-label="Tutti i gruppi"
            className="glass relative flex h-11 items-center gap-0.5 rounded-full pr-4 pl-2 font-semibold text-ink transition-transform duration-300 ease-spring active:scale-95"
          >
            <BackIcon className="size-6" />
            Gruppi
          </Link>
        }
      />
      <nav aria-label="Sezioni del gruppo" className="mx-auto w-full max-w-xl px-4 pb-4 lg:max-w-2xl">
        <div className="grid grid-cols-2 gap-1 rounded-full bg-fill p-1">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              replace
              className={({ isActive }) =>
                cx("flex min-h-11 items-center justify-center rounded-full text-[0.9375rem] font-semibold", isActive ? "bg-card text-brand-ink shadow-sm" : "text-muted")
              }
            >
              {t.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  );
}
