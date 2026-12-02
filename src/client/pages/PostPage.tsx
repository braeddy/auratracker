import { Link, useParams } from "react-router";
import { usePost, useVotes } from "../api/posts";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { Comments } from "../components/Comments";
import { PostCard } from "../components/PostCard";
import { Card, ErrorBox, FullScreenSpinner, Spinner, TopBar } from "../components/ui";
import { useGroupContext } from "./GroupLayout";

export function PostPage() {
  const { group } = useGroupContext();
  const { postId = "" } = useParams();
  const post = usePost(postId);
  const closed = post.data ? post.data.status !== "open" : false;
  const votes = useVotes(postId, closed);

  if (post.isPending) return <FullScreenSpinner />;
  return (
    <>
      <TopBar title="Post" subtitle={`${group.emoji} ${group.name}`} back={`/g/${group.id}`} />
      <main className="px-safe space-y-4 py-4">
        {post.isError ? (
          <ErrorBox error={post.error} />
        ) : (
          <>
            <PostCard post={post.data} detail />
            {closed && (
              <Card className="p-4">
                <h2 className="mb-2 text-sm font-bold text-ink-300">Chi ha votato cosa</h2>
                {votes.isPending && <Spinner className="text-aura-400" />}
                {votes.isError && <ErrorBox error={votes.error} />}
                {votes.data?.length === 0 && <p className="text-sm text-ink-400">Nessun voto.</p>}
                <ul className="divide-y divide-white/5">
                  {votes.data?.map((v) => (
                    <li key={v.user.id} className="flex items-center gap-3 py-2.5">
                      <Link to={`/g/${group.id}/m/${v.user.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                        <Avatar user={v.user} size={32} />
                        <span className="truncate font-semibold">{v.user.displayName}</span>
                      </Link>
                      <AuraNumber value={v.value} signed colored className="max-w-[55%] text-right" />
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <Comments post={post.data} isAdmin={group.role === "admin"} />
          </>
        )}
      </main>
    </>
  );
}
