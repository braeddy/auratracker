import { useBlock, useBlockedUsers } from "../../common/reports";
import { FriendRow } from "../components/FriendRow";
import { Button, EmptyState, ErrorBox, Page, RowList, Spinner, TopBar } from "../components/ui";
import { useToast } from "../lib/toast";

/** /profilo/bloccati — le persone che hai bloccato (dalla 2.16.0), con «Sblocca». Lo sai solo tu. */
export function BlockedPage() {
  const blocked = useBlockedUsers();
  const block = useBlock();
  const toast = useToast();
  return (
    <>
      <TopBar title="Persone bloccate" back="/impostazioni" />
      <Page>
        <p className="mb-4 text-base text-muted">
          Chi blocchi non vede i tuoi post e il tuo profilo, non può commentare né chiederti l'amicizia, e tu non vedi i suoi. Non
          riceve nessun avviso, né quando lo blocchi né quando lo sblocchi.
        </p>
        {blocked.isPending && <Spinner className="text-brand-ink" />}
        {blocked.isError && <ErrorBox error={blocked.error} onRetry={() => void blocked.refetch()} />}
        {blocked.data?.length === 0 && (
          <EmptyState emoji="🕊️" title="Nessuna persona bloccata">
            Per bloccare qualcuno apri il suo profilo e tocca «Blocca».
          </EmptyState>
        )}
        {blocked.data && blocked.data.length > 0 && (
          <RowList>
            {blocked.data.map((u) => (
              <FriendRow
                key={u.id}
                user={u}
                action={
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={block.isPending}
                    onClick={() => block.mutate({ userId: u.id, block: false }, { onSuccess: () => toast({ message: `Hai sbloccato ${u.displayName}.` }) })}
                  >
                    Sblocca
                  </Button>
                }
              />
            ))}
          </RowList>
        )}
        {block.error && (
          <div className="mt-3">
            <ErrorBox error={block.error} />
          </div>
        )}
      </Page>
    </>
  );
}
