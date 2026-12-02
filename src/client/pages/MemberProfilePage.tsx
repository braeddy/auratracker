import { Link, useParams } from "react-router";
import { formatFull } from "../../shared/aura";
import { useFeed } from "../api/posts";
import { useMemberProfile } from "../api/stats";
import { AuraChart } from "../components/AuraChart";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { LoadMore } from "../components/InfiniteList";
import { PostCard } from "../components/PostCard";
import { Card, EmptyState, ErrorBox, FullScreenSpinner, TopBar } from "../components/ui";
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
        <div className="px-safe py-6">
          <ErrorBox error={profile.error} />
        </div>
      </>
    );
  const p = profile.data;
  const list = posts.data?.pages.flatMap((pg) => pg.items) ?? p.posts;

  return (
    <>
      <TopBar title={p.member.user.displayName} subtitle={`${group.emoji} ${group.name}`} back />
      <main className="px-safe space-y-4 py-4">
        <Card className="animate-rise relative overflow-hidden p-6 text-center">
          <div className="pointer-events-none absolute inset-x-0 -top-20 mx-auto size-56 rounded-full bg-aura-500/25 blur-3xl" />
          <div className="relative">
            <Avatar user={p.member.user} size={84} className="mx-auto ring-4 ring-aura-500/40" />
            <h2 className="mt-3 text-xl font-black">{p.member.user.displayName}</h2>
            <p className="text-sm text-ink-400">
              @{p.member.user.username} · {p.rank}° in classifica {p.member.role === "admin" && "· 👑 admin"}
            </p>
            <p className="mt-4 text-[11px] font-bold tracking-wider text-ink-400 uppercase">Aura totale</p>
            <AuraNumber value={p.member.aura} colored full className="text-[clamp(1.5rem,9vw,2.5rem)] leading-tight" />
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="mb-2 text-sm font-bold text-ink-300">Aura nel tempo</h3>
          <AuraChart points={p.history} />
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Card className="min-w-0 p-4">
            <p className="text-xs font-bold text-ink-400">🚀 Miglior guadagno</p>
            {p.bestGain ? (
              <Link to={`/g/${group.id}/p/${p.bestGain.postId}`} title={formatFull(p.bestGain.delta, true)}>
                <AuraNumber value={p.bestGain.delta} signed colored className="text-xl" />
              </Link>
            ) : (
              <p className="text-sm text-ink-400">—</p>
            )}
          </Card>
          <Card className="min-w-0 p-4">
            <p className="text-xs font-bold text-ink-400">💀 Peggior perdita</p>
            {p.worstLoss ? (
              <Link to={`/g/${group.id}/p/${p.worstLoss.postId}`}>
                <AuraNumber value={p.worstLoss.delta} signed colored className="text-xl" />
              </Link>
            ) : (
              <p className="text-sm text-ink-400">—</p>
            )}
          </Card>
        </div>

        {userId !== me.id && (
          <Link
            to={`/g/${group.id}/nuovo?membro=${userId}`}
            className="flex min-h-12 items-center justify-center rounded-2xl bg-aura-500 font-bold text-white shadow-lg shadow-aura-500/25 active:scale-[0.97]"
          >
            Crea un post su {p.member.user.displayName.split(" ")[0]}
          </Link>
        )}

        <h3 className="pt-2 text-sm font-bold text-ink-300">Post che lo riguardano</h3>
        {list.length === 0 && <EmptyState emoji="🫙" title="Ancora nessun post" />}
        {list.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
        <LoadMore hasMore={!!posts.hasNextPage} loading={posts.isFetchingNextPage} onLoad={() => void posts.fetchNextPage()} />
      </main>
    </>
  );
}
