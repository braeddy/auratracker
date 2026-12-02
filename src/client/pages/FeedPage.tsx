import { EmptyState } from "../components/ui";
import { GroupHeader, useGroupContext } from "./GroupLayout";

export function FeedPage() {
  const { group } = useGroupContext();
  return (
    <>
      <GroupHeader group={group} />
      <EmptyState emoji="📭" title="Ancora nessun post">
        I post e le votazioni arrivano nella prossima fase.
      </EmptyState>
    </>
  );
}
