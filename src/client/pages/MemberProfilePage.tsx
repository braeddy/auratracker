import { Link, useParams } from "react-router";
import { formatFull } from "../../shared/aura";
import { useFeed } from "../api/posts";
import { useMemberProfile } from "../api/stats";
import { AuraChart } from "../components/AuraChart";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { Hero, HeroLabel, heroNumberClass } from "../components/Hero";
import { ChevronRightIcon } from "../components/icons";
import { LoadMore } from "../components/InfiniteList";
import { PostCard } from "../components/PostCard";
import { EmptyState, ErrorBox, FullScreenSpinner, Page, Section, TopBar, buttonClass, cx } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { useGroupContext } from "./GroupLayout";

export function MemberProfilePage() {
  const { group } = useGroupContext();
  const me = useCurrentUser();
  const { userId = "" } = useParams();
  const profile = useMemberProfile(group.id, userId);
  const posts = useFeed(group.id, userId);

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
  const list = posts.data?.pages.flatMap((pg) => pg.items) ?? p.posts;

  return (
    <>
      <TopBar title={p.member.user.displayName} subtitle={`${group.emoji} ${group.name}`} back />
      <Page>
        <Hero>
          <div className="flex items-center gap-3">
            <Avatar user={p.member.user} size={56} className="ring-4 ring-white/15" />
            <div className="min-w-0">
              <p className="font-semibold break-words">{p.member.user.displayName}</p>
              <p className="text-sm text-white/75">
                @{p.member.user.username}
                {p.member.role === "admin" && " · 👑 admin"}
              </p>
            </div>
          </div>
          <div className="mt-5">
            <HeroLabel>Aura totale</HeroLabel>
            <AuraNumber value={p.member.aura} signed colored className={cx(heroNumberClass, "mt-1")} />
            <p className="mt-3 text-white/75">
              <span className="font-semibold text-white">{p.rank}°</span> in classifica
            </p>
          </div>
          {userId !== me.id && (
            <Link to={`/g/${group.id}/nuovo?membro=${userId}`} className={cx(buttonClass("primary", "sm"), "mt-5 w-full")}>
              Crea un post su {p.member.user.displayName.split(" ")[0]}
            </Link>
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
                <Link key={label} to={`/g/${group.id}/p/${rec.postId}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-fill/60 active:bg-fill" title={formatFull(rec.delta, true)}>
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

        <Section title="Post che lo riguardano">
          {list.length === 0 && <EmptyState emoji="🫙" title="Ancora nessun post" />}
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
