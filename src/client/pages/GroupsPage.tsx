import { Link } from "react-router";
import { useGroups } from "../api/groups";
import { AuraNumber } from "../components/AuraNumber";
import { ChevronRightIcon, LinkIcon, PlusIcon } from "../components/icons";
import { EmptyState, ErrorBox, Page, Section, Spinner, TopBar, buttonClass, cx } from "../components/ui";

/** I gruppi servono solo per le classifiche: chi è più in alto con la sua aura totale. */
export function GroupsPage() {
  const groups = useGroups();
  return (
    <>
      <TopBar large title="Gruppi" />
      <Page className="pt-0">
        <div className="mb-6 grid grid-cols-2 gap-2">
          <Link to="/gruppi/nuovo" className={cx(buttonClass("secondary"), "w-full")}>
            <PlusIcon className="size-5" strokeWidth={2.6} /> Crea gruppo
          </Link>
          <Link to="/unisciti" className={cx(buttonClass("secondary"), "w-full")}>
            <LinkIcon className="size-5" /> Unisciti
          </Link>
        </div>

        <Section title="Le tue classifiche">
          {groups.isPending && (
            <div className="grid place-items-center py-10 text-brand-ink">
              <Spinner />
            </div>
          )}
          {groups.isError && <ErrorBox error={groups.error} onRetry={() => void groups.refetch()} />}
          {groups.data?.length === 0 && (
            <EmptyState emoji="🏆" title="Ancora nessun gruppo">
              Crea un gruppo e manda il codice ai tuoi amici: vedrete chi ha più aura. L'aura è una sola, guadagnata con i post di tutti i tuoi amici.
            </EmptyState>
          )}
          {groups.data && groups.data.length > 0 && (
            <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
              {groups.data.map((g) => (
                <Link key={g.id} to={`/g/${g.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-fill/60 active:bg-fill">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-fill text-[1.5rem]">{g.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{g.name}</span>
                    <span className="block text-sm text-muted">
                      {g.memberCount} {g.memberCount === 1 ? "membro" : "membri"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-lg font-extrabold tabular-nums">{g.myRank}°</span>
                    <span className="block text-sm text-muted">su {g.memberCount}</span>
                  </span>
                  <ChevronRightIcon className="size-5 shrink-0 text-muted" />
                </Link>
              ))}
            </div>
          )}
          {groups.data && groups.data.length > 0 && (
            <p className="mt-2 px-1 text-sm text-muted">
              La tua aura totale è <AuraNumber value={groups.data[0]!.myAura} signed colored className="text-sm" />, la stessa in tutti i gruppi.
            </p>
          )}
        </Section>
      </Page>
    </>
  );
}
