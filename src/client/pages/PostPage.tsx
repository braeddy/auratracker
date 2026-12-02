import { Link, useNavigate, useParams } from "react-router";
import { useDeletePost, usePost, useVotes } from "../api/posts";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { Comments } from "../components/Comments";
import { Hero, HeroBar, HeroLabel, heroNumberClass } from "../components/Hero";
import { PendingVoters } from "../components/PendingVoters";
import { ClosedSummary, PostHeader, VoteArea } from "../components/PostCard";
import { PostMedia } from "../components/PostMedia";
import { ReactionBar } from "../components/ReactionBar";
import { Button, ErrorBox, FullScreenSpinner, Page, Section, Spinner, TopBar, cx } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { countdown, useNow } from "../lib/time";
import { useGroupContext } from "./GroupLayout";

export function PostPage() {
  const { group } = useGroupContext();
  const { postId = "" } = useParams();
  const post = usePost(postId);
  const closed = post.data ? post.data.status !== "open" : false;
  const votes = useVotes(postId, closed);
  const now = useNow();
  const me = useCurrentUser();
  const remove = useDeletePost(group.id);
  const navigate = useNavigate();

  if (post.isPending) return <FullScreenSpinner />;
  if (post.isError)
    return (
      <>
        <TopBar title="Post" back={`/g/${group.id}`} />
        <Page>
          <ErrorBox error={post.error} />
        </Page>
      </>
    );

  const p = post.data;
  const pct = p.eligibleCount ? (p.votersCount / p.eligibleCount) * 100 : 0;
  const result = p.status === "closed" && p.result ? BigInt(p.result.avg) : null;

  return (
    <>
      <TopBar title="Post" subtitle={`${group.emoji} ${group.name}`} back={`/g/${group.id}`} />
      <Page>
        <Hero>
          <PostHeader post={p} onDark />
          <div className="mt-5">
            {p.status === "open" ? (
              <>
                <HeroLabel>Si chiude tra</HeroLabel>
                <p className={cx(heroNumberClass, "mt-1")}>{countdown(p.closesAt - now)}</p>
                <p className="mt-3 text-white/75">
                  <span className="font-semibold text-white tabular-nums">
                    {p.votersCount} su {p.eligibleCount}
                  </span>{" "}
                  hanno votato · i voti restano segreti fino alla fine
                </p>
                <HeroBar pct={pct} label="Voti raccolti" />
              </>
            ) : result !== null ? (
              <>
                <HeroLabel>{result >= 0n ? "Aura guadagnata" : "Aura persa"}</HeroLabel>
                <AuraNumber value={p.result!.avg} signed colored className={cx(heroNumberClass, "mt-1")} />
                <p className="mt-3 text-white/75">
                  media di <span className="font-semibold text-white">{p.result!.voters} voti</span> · da{" "}
                  <AuraNumber value={p.result!.min} signed className="text-base font-semibold text-white" /> a{" "}
                  <AuraNumber value={p.result!.max} signed className="text-base font-semibold text-white" />
                </p>
              </>
            ) : (
              <>
                <HeroLabel>Votazione non valida</HeroLabel>
                <p className={cx(heroNumberClass, "mt-1")}>🫠</p>
                <p className="mt-3 text-white/75">Nessuna aura assegnata.</p>
              </>
            )}
          </div>
        </Hero>

        <Section>
          <div className="space-y-4 rounded-2xl bg-card p-4">
            <p className="text-base leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{p.body}</p>
            <PostMedia post={p} />
            {p.status === "open" ? (
              <>
                <VoteArea post={p} primary />
                <div className="border-t border-line pt-4">
                  <PendingVoters post={p} />
                </div>
              </>
            ) : (
              p.status === "invalid" && <ClosedSummary post={p} />
            )}
            <div className="border-t border-line pt-3">
              <ReactionBar post={p} />
            </div>
          </div>
        </Section>

        {closed && (
          <Section title="Chi ha votato cosa">
            {votes.isPending && <Spinner className="text-brand-ink" />}
            {votes.isError && <ErrorBox error={votes.error} />}
            {votes.data?.length === 0 && <p className="px-1 text-base text-muted">Nessun voto.</p>}
            {votes.data && votes.data.length > 0 && (
              <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                {votes.data.map((v) => (
                  <Link key={v.user.id} to={`/g/${group.id}/m/${v.user.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-fill/60 active:bg-fill">
                    <Avatar user={v.user} size={36} />
                    <span className="min-w-0 flex-1 font-semibold break-words">{v.user.displayName}</span>
                    <AuraNumber value={v.value} signed colored className="max-w-[55%] text-right text-lg" />
                  </Link>
                ))}
              </div>
            )}
          </Section>
        )}

        <Comments post={p} isAdmin={group.role === "admin"} />

        {(p.author.id === me.id || group.role === "admin") && (
          <Section>
            {remove.error && (
              <div className="mb-2">
                <ErrorBox error={remove.error} />
              </div>
            )}
            <Button
              variant="danger"
              className="w-full"
              loading={remove.isPending}
              onClick={() => {
                const msg =
                  p.status === "closed" && p.result
                    ? `Eliminare il post? L'aura assegnata a ${p.target.displayName} viene tolta, insieme a voti e commenti. Non si può annullare.`
                    : "Eliminare il post? Spariscono anche voti, commenti e reazioni. Non si può annullare.";
                if (confirm(msg)) remove.mutate(p.id, { onSuccess: () => navigate(`/g/${group.id}`, { replace: true }) });
              }}
            >
              Elimina post
            </Button>
          </Section>
        )}
      </Page>
    </>
  );
}
