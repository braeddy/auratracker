import { Link } from "react-router";
import { useFriendFeed } from "../api/friends";
import { useGroups } from "../api/groups";
import { FriendPostCard } from "../components/FriendPostCard";
import { LoadMore } from "../components/InfiniteList";
import { AuraNumber } from "../components/AuraNumber";
import { Hero, HeroLabel, HeroShortcuts, heroNumberClass } from "../components/Hero";
import { ChevronRightIcon, LinkIcon, PlusIcon } from "../components/icons";
import { EmptyState, ErrorBox, Page, Section, Spinner, TopBar } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";

export function HomePage() {
  const me = useCurrentUser();
  const groups = useGroups();
  const pending = groups.data?.reduce((n, g) => n + g.pendingVotes, 0) ?? 0;
  const groupsWithPending = groups.data?.filter((g) => g.pendingVotes > 0).length ?? 0;

  return (
    <>
      <TopBar large title={`Ciao, ${me.displayName.split(" ")[0]}`} />
      <Page className="pt-0">
        <Hero>
          <HeroLabel>Votazioni che ti aspettano</HeroLabel>
          <p className={`${heroNumberClass} mt-1`}>{groups.isPending ? "…" : pending}</p>
          <p className="mt-3 text-white/75">
            {pending === 0 ? (
              "Sei in pari: nessun voto da dare."
            ) : (
              <>
                in <span className="font-semibold text-white">{groupsWithPending}</span> {groupsWithPending === 1 ? "gruppo" : "gruppi"}
              </>
            )}
          </p>
          <HeroShortcuts
            items={[
              { to: "/gruppi/nuovo", icon: <PlusIcon className="size-6" strokeWidth={2.6} />, label: "Crea gruppo" },
              { to: "/unisciti", icon: <LinkIcon className="size-6" />, label: "Unisciti con un codice" },
            ]}
          />
        </Hero>

        <Section title="I tuoi gruppi">
          {groups.isPending && (
            <div className="grid place-items-center py-10 text-brand-ink">
              <Spinner />
            </div>
          )}
          {groups.isError && <ErrorBox error={groups.error} onRetry={() => void groups.refetch()} />}
          {groups.data?.length === 0 && (
            <EmptyState emoji="🫥" title="Ancora nessun gruppo">
              Crea un gruppo e manda il codice ai tuoi amici, oppure unisciti con il codice che ti hanno mandato.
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
                      {g.pendingVotes > 0 && <span className="font-semibold text-warn-ink"> · {g.pendingVotes} da votare</span>}
                    </span>
                  </span>
                  <span className="max-w-[40%] text-right">
                    <AuraNumber value={g.myAura} colored className="text-lg" />
                    <span className="block text-sm text-muted">la tua aura</span>
                  </span>
                  <ChevronRightIcon className="size-5 shrink-0 text-muted" />
                </Link>
              ))}
            </div>
          )}
        </Section>

        <FriendFeedSection />
      </Page>
    </>
  );
}

/** Post che riguardano i tuoi amici, da tutti i loro gruppi. */
function FriendFeedSection() {
  const feed = useFriendFeed();
  const pages = feed.data?.pages ?? [];
  const items = pages.flatMap((p) => p.items);
  const groups = Object.assign({}, ...pages.map((p) => p.groups)) as Record<string, { name: string; emoji: string }>;
  return (
    <Section
      title="Dagli amici"
      action={
        <Link to="/amici" className="py-1 text-[0.9375rem] font-semibold text-brand-ink">
          Amici
        </Link>
      }
    >
      {feed.isPending && <Spinner className="text-brand-ink" />}
      {feed.isError && <ErrorBox error={feed.error} onRetry={() => void feed.refetch()} />}
      {feed.isSuccess && items.length === 0 && (
        <EmptyState emoji="🤝" title="Qui vedrai i post sui tuoi amici">
          Anche quelli dei loro gruppi. <Link to="/amici" className="font-semibold text-brand-ink">Cerca un amico</Link> e mandagli una richiesta.
        </EmptyState>
      )}
      <div className="space-y-4">
        {items.map((p) => (
          <div key={p.id} className="animate-rise-in">
            <FriendPostCard post={p} group={groups[p.groupId]} />
          </div>
        ))}
      </div>
      <LoadMore hasMore={!!feed.hasNextPage} loading={feed.isFetchingNextPage} onLoad={() => void feed.fetchNextPage()} />
    </Section>
  );
}
