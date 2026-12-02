import { useCurrentUser } from "../lib/currentUser";
import { EmptyState, TopBar } from "../components/ui";

export function HomePage() {
  const me = useCurrentUser();
  return (
    <>
      <TopBar title={`Ciao, ${me.displayName} 👋`} />
      <EmptyState emoji="🫥" title="Ancora nessun gruppo">
        I gruppi arrivano nella prossima fase.
      </EmptyState>
    </>
  );
}
