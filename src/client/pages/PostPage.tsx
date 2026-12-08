import { joinNames } from "../../shared/people";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useMarkMentionsSeen, useMarkPostSeen } from "../api/notifications";
import { useDeletePost, useGivers, usePost } from "../api/posts";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { Comments } from "../components/Comments";
import { Hero, HeroLabel, heroNumberClass } from "../components/Hero";
import { AuraSummary, GiveArea, PostHeader } from "../components/PostCard";
import { PostMedia } from "../components/PostMedia";
import { ReactionBar } from "../components/ReactionBar";
import { ReportSheet } from "../components/ReportSheet";
import { FlagIcon } from "../components/icons";
import { Button, ErrorBox, FullScreenSpinner, Page, Section, Spinner, TopBar, cx } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";

export function PostPage() {
  const { postId = "" } = useParams();
  const post = usePost(postId);
  const votes = useGivers(postId);
  const me = useCurrentUser();
  const remove = useDeletePost();
  const navigate = useNavigate();
  const [reporting, setReporting] = useState(false);
  // aperto il post, le sue notifiche sono lette anche senza passare dalla campanella
  const markSeen = useMarkPostSeen();
  const loaded = post.isSuccess;
  useEffect(() => {
    if (loaded) markSeen(postId);
  }, [loaded, postId, markSeen]);
  useMarkMentionsSeen(loaded ? postId : undefined);

  if (post.isPending) return <FullScreenSpinner />;
  if (post.isError)
    return (
      <>
        <TopBar title="Post" back="/" />
        <Page>
          <ErrorBox error={post.error} />
        </Page>
      </>
    );

  const p = post.data;
  const total = BigInt(p.auraTotal);

  return (
    <>
      <TopBar title="Post" back="/" />
      <Page>
        <Hero>
          <PostHeader post={p} onDark />
          <div className="mt-5">
            {p.status === "invalid" ? (
              <>
                <HeroLabel>Votazione non valida</HeroLabel>
                <p className={cx(heroNumberClass, "mt-1")}>🫠</p>
                <p className="mt-3 text-white/75">Post di prima della versione 1.0: nessuna aura assegnata.</p>
              </>
            ) : (
              <>
                <HeroLabel>{total >= 0n ? "Aura guadagnata" : "Aura persa"}</HeroLabel>
                <AuraNumber value={p.auraTotal} signed colored className={cx(heroNumberClass, "mt-1")} />
                <p className="mt-3 text-white/75">
                  {p.status === "closed" ? (
                    <>
                      media di <span className="font-semibold text-white">{p.giversCount} voti</span> · votazione di prima della 1.0
                    </>
                  ) : p.archived ? (
                    <>
                      da <span className="font-semibold text-white">{p.giversCount} {p.giversCount === 1 ? "amico" : "amici"}</span> · ricordo di prima dell'azzeramento
                    </>
                  ) : p.giversCount === 0 ? (
                    "Nessuno ha ancora dato aura."
                  ) : (
                    <>
                      data da <span className="font-semibold text-white">{p.giversCount} {p.giversCount === 1 ? "amico" : "amici"}</span>
                    </>
                  )}
                </p>
              </>
            )}
          </div>
        </Hero>

        <Section>
          <div className="space-y-4 rounded-2xl bg-card p-4">
            {p.body && <p className="text-base leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{p.body}</p>}
            <PostMedia post={p} />
            {p.status === "invalid" && <AuraSummary post={p} />}
            <GiveArea post={p} primary />
            <div className="border-t border-line pt-3">
              <ReactionBar post={p} />
            </div>
          </div>
        </Section>

        {p.status !== "invalid" && (
          <Section title={p.status === "closed" ? "Chi ha votato cosa" : "Chi ha dato aura"}>
            {votes.isPending && <Spinner className="text-brand-ink" />}
            {votes.isError && <ErrorBox error={votes.error} />}
            {votes.data?.length === 0 && <p className="px-1 text-base text-muted">Ancora nessuno.</p>}
            {votes.data && votes.data.length > 0 && (
              <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                {votes.data.map((v) => (
                  <Link key={v.user.id} to={`/u/${v.user.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-fill/60 active:bg-fill">
                    <Avatar user={v.user} size={36} />
                    <span className="min-w-0 flex-1 font-semibold break-words">{v.user.displayName}</span>
                    <AuraNumber value={v.value} signed colored className="max-w-[55%] text-right text-lg" />
                  </Link>
                ))}
              </div>
            )}
          </Section>
        )}

        <Comments post={p} canModerate={p.author.id === me.id} />

        {p.author.id === me.id && (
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
                  p.auraTotal !== "0"
                    ? `Eliminare il post? L'aura che ha portato a ${joinNames(p.people.map((u) => u.displayName))} viene tolta, insieme a commenti e reazioni. Non si può annullare.`
                    : "Eliminare il post? Spariscono anche commenti e reazioni. Non si può annullare.";
                if (confirm(msg)) remove.mutate(p.id, { onSuccess: () => navigate("/", { replace: true }) });
              }}
            >
              Elimina post
            </Button>
          </Section>
        )}

        {/* segnalare un post (dalla 2.16.0): non il proprio */}
        {p.author.id !== me.id && (
          <div className="mt-2 flex justify-center">
            <button type="button" onClick={() => setReporting(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-semibold text-muted hover:bg-fill">
              <FlagIcon className="size-5" />
              Segnala il post
            </button>
          </div>
        )}
        {reporting && <ReportSheet kind="post" targetId={p.id} name={p.author.displayName} onClose={() => setReporting(false)} />}
      </Page>
    </>
  );
}
