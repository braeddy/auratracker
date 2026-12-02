import { Navigate } from "react-router";
import { useGroups } from "../api/groups";
import { EmptyState, ErrorBox, FullScreenSpinner, Page, RowLink, RowList, Section, TopBar } from "../components/ui";

/** Il «+» fuori da un gruppo: scegli dove pubblicare (con un gruppo solo si va dritti). */
export function ChooseGroupPage() {
  const groups = useGroups();
  if (groups.isPending) return <FullScreenSpinner />;
  if (groups.data?.length === 1) return <Navigate to={`/g/${groups.data[0]!.id}/nuovo`} replace />;
  return (
    <>
      <TopBar title="Nuovo post" back="/" />
      <Page>
        {groups.isError && <ErrorBox error={groups.error} onRetry={() => void groups.refetch()} />}
        {groups.data?.length === 0 && (
          <EmptyState emoji="🫥" title="Prima serve un gruppo">
            Crea un gruppo o unisciti a uno con il codice, poi potrai pubblicare.
          </EmptyState>
        )}
        {groups.data && groups.data.length > 1 && (
          <Section title="In quale gruppo?">
            <RowList>
              {groups.data.map((g) => (
                <RowLink key={g.id} to={`/g/${g.id}/nuovo`} icon={g.emoji} title={g.name} detail={`${g.memberCount} membri`} />
              ))}
            </RowList>
          </Section>
        )}
      </Page>
    </>
  );
}
