import { Link, Outlet, useOutletContext, useParams } from "react-router";
import type { GroupDetail } from "../../shared/types";
import { useGroup } from "../api/groups";
import { useUnreadCount } from "../api/notifications";
import { BackIcon } from "../components/icons";
import { ErrorBox, FullScreenSpinner, Page, TopBar } from "../components/ui";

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

/**
 * Intestazione delle sezioni del gruppo (Feed, Classifica, Membri): titolo grande con il nome del gruppo.
 * Le sezioni si cambiano dalla barra in basso; la freccia riporta a tutti i gruppi.
 */
export function GroupHeader({ group, section }: { group: GroupDetail; section: string }) {
  const unread = useUnreadCount().data;
  return (
    <TopBar
      large
      title={`${group.emoji} ${group.name}`}
      subtitle={section}
      left={
        <Link
          to="/"
          aria-label={unread ? `Tutti i gruppi (${unread} notifiche non lette)` : "Tutti i gruppi"}
          className="glass relative flex h-11 items-center gap-0.5 rounded-full pr-4 pl-2 font-semibold text-ink transition-transform duration-300 ease-spring active:scale-95"
        >
          <BackIcon className="size-6" />
          Gruppi
          {!!unread && <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full bg-bad ring-2 ring-canvas" aria-hidden />}
        </Link>
      }
    />
  );
}
