import { EmptyState, TopBar } from "../components/ui";

export function NotificationsPage() {
  return (
    <>
      <TopBar title="Notifiche" />
      <EmptyState emoji="🔔" title="Nessuna notifica" />
    </>
  );
}
