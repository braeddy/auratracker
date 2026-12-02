import { Link, NavLink, Outlet, useLocation, useOutletContext, useParams } from "react-router";
import type { GroupDetail } from "../../shared/types";
import { useGroup } from "../api/groups";
import { SettingsIcon } from "../components/icons";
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
        <TopBar title="Gruppo" back="/" />
        <Page>
          <ErrorBox error={group.error} />
        </Page>
      </>
    );
  return <Outlet context={{ group: group.data }} />;
}

/** Barra del gruppo con titolo grande e selettore Feed / Classifica. */
export function GroupHeader({ group }: { group: GroupDetail }) {
  const { pathname } = useLocation();
  const tabs = [
    { to: `/g/${group.id}`, label: "Feed" },
    { to: `/g/${group.id}/classifica`, label: "Classifica" },
  ];
  const active = pathname.endsWith("/classifica") ? 1 : 0;
  return (
    <>
      <TopBar
        large
        back="/"
        title={`${group.emoji} ${group.name}`}
        right={
          <Link
            to={`/g/${group.id}/impostazioni`}
            aria-label="Impostazioni del gruppo"
            className="glass grid size-11 place-items-center rounded-full text-ink transition-transform duration-300 ease-spring active:scale-90"
          >
            <SettingsIcon className="size-5" />
          </Link>
        }
      />
      <nav aria-label="Sezioni del gruppo" className="mx-auto w-full max-w-2xl px-4 pb-4 lg:px-6">
        <div className="relative flex rounded-full bg-ink/[.07] p-1">
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 rounded-full bg-thumb shadow-[0_1px_2px_rgba(0,0,0,.1),0_4px_12px_-4px_rgba(0,0,0,.16)] transition-transform duration-500 ease-spring"
            style={{ width: "calc((100% - .5rem) / 2)", transform: `translateX(${active * 100}%)` }}
          />
          {tabs.map((t, i) => (
            <NavLink
              key={t.to}
              to={t.to}
              end
              replace
              aria-current={i === active ? "page" : undefined}
              className={cx("relative grid min-h-10 flex-1 basis-0 place-items-center rounded-full font-semibold transition-colors", i === active ? "text-ink" : "text-muted")}
            >
              {t.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  );
}
