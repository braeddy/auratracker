import { Link, useParams } from "react-router";
import { formatFull } from "../../shared/aura";
import { useFriendAction } from "../api/friends";
import { useFeed } from "../api/posts";
import { useUserProfile } from "../api/stats";
import { AuraChart } from "../components/AuraChart";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { Hero, HeroLabel, heroNumberClass } from "../components/Hero";
import { ChevronRightIcon } from "../components/icons";
import { LoadMore } from "../components/InfiniteList";
import { PostCard } from "../components/PostCard";
import { Button, EmptyState, ErrorBox, FullScreenSpinner, Page, Section, Spinner, TopBar, buttonClass, cx } from "../components/ui";

/** Profilo di una persona: aura totale, andamento, record e i post che la riguardano (quelli che puoi vedere). */
export function UserProfilePage() {
  const { userId = "" } = useParams();
  const profile = useUserProfile(userId);
  const posts = useFeed(userId);
  const friend = useFriendAction();

  if (profile.isPending) return <FullScreenSpinner />;
  if (profile.isError)
    return (
      <>
        <TopBar title="Profilo" back />
        <Page>
          <ErrorBox error={profile.error} />
        </Page>
      </>
    );
  const p = profile.data;
  const first = p.user.displayName.split(" ")[0];
  const list = posts.data?.pages.flatMap((pg) => pg.items) ?? [];
  const isMe = p.friendship === "self";

  return (
    <>
      <TopBar title={isMe ? "Il tuo profilo" : p.user.displayName} back />
      <Page>
        <Hero>
          <div className="flex items-center gap-3">
            <Avatar user={p.user} size={56} className="ring-4 ring-white/15" />
            <div className="min-w-0">
              <p className="font-semibold break-words">{p.user.displayName}</p>
              <p className="text-sm text-white/75">
                @{p.user.username}
                {p.friendship === "friends" && " · amici"}
              </p>
            </div>
          </div>
          <div className="mt-5">
            <HeroLabel>Aura totale</HeroLabel>
            <AuraNumber value={p.aura} signed colored className={cx(heroNumberClass, "mt-1")} />
          </div>
          {p.friendship === "friends" && (
            <Link to={`/nuovo?persona=${p.user.id}`} className={cx(buttonClass("primary", "sm"), "mt-5 w-full")}>
              Crea un post su {first}
            </Link>
          )}
          {(p.friendship === "none" || p.friendship === "incoming") && (
            <Button size="sm" className="mt-5 w-full" loading={friend.isPending} onClick={() => friend.mutate({ userId: p.user.id, action: "add" })}>
              {p.friendship === "incoming" ? `Accetta la richiesta di ${first}` : "Aggiungi agli amici"}
            </Button>
          )}
          {p.friendship === "outgoing" && <p className="mt-5 text-center text-sm text-white/75">Richiesta di amicizia inviata</p>}
          {friend.error && (
            <div className="mt-3">
              <ErrorBox error={friend.error} />
            </div>
          )}
        </Hero>

        <Section title="Aura nel tempo">
          <div className="rounded-2xl bg-card p-4">
            <AuraChart points={p.history} />
          </div>
        </Section>

        <Section title="Record">
          <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
            {[
              { label: "Miglior guadagno", icon: "🚀", rec: p.bestGain },
              { label: "Peggior perdita", icon: "💀", rec: p.worstLoss },
            ].map(({ label, icon, rec }) =>
              rec ? (
                <Link key={label} to={`/p/${rec.postId}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-fill/60 active:bg-fill" title={formatFull(rec.delta, true)}>
                  <span className="grid size-8 place-items-center text-[1.375rem]">{icon}</span>
                  <span className="min-w-0 flex-1 font-semibold">{label}</span>
                  <AuraNumber value={rec.delta} signed colored className="text-lg" />
                  <ChevronRightIcon className="size-5 shrink-0 text-muted" />
                </Link>
              ) : (
                <div key={label} className="flex min-h-14 items-center gap-3 px-4 py-3">
                  <span className="grid size-8 place-items-center text-[1.375rem]">{icon}</span>
                  <span className="min-w-0 flex-1 font-semibold">{label}</span>
                  <span className="text-muted">ancora nessuno</span>
                </div>
              ),
            )}
          </div>
        </Section>

        <Section title={isMe ? "Post su di te" : `Post su ${first}`}>
          {posts.isPending && <Spinner className="text-brand-ink" />}
          {posts.isError && <ErrorBox error={posts.error} />}
          {posts.isSuccess && list.length === 0 && (
            <EmptyState emoji="🫙" title="Nessun post da vedere">
              {p.friendship === "friends" || isMe ? "Ancora nessun post." : `Vedi i post su ${first} quando siete amici.`}
            </EmptyState>
          )}
          <div className="space-y-3">
            {list.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
          <LoadMore hasMore={!!posts.hasNextPage} loading={posts.isFetchingNextPage} onLoad={() => void posts.fetchNextPage()} />
        </Section>
      </Page>
    </>
  );
}
