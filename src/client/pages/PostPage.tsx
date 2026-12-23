import { joinNames } from "../../shared/people";
import { useCallback, useEffect, useRef, useState } from "react";
import { offenseError } from "../../shared/moderation";
import { canShareStory } from "../../shared/story";
import { LIMITS } from "../../shared/schemas";
import { Link, useNavigate, useParams } from "react-router";
import { useMarkMentionsSeen, useMarkPostSeen } from "../api/postSeen";
import { useArchivePost, useDeletePost, useEditPost, useGivers, usePost } from "../../common/posts";
import { MediaConsentBox, RemoveMediaButton } from "../components/MediaConsent";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { Comments } from "../components/Comments";
import { Hero, HeroLabel, heroNumberClass } from "../components/Hero";
import { AuraSummary, GiveArea, PostHeader } from "../components/PostCard";
import { PostMedia } from "../components/PostMedia";
import { ReactionBar } from "../components/ReactionBar";
import { StorySheet } from "../components/StorySheet";
import { ReportSheet } from "../components/ReportSheet";
import { ArchiveIcon, FlagIcon, MoreIcon, PencilIcon, ShareIcon } from "../components/icons";
import { BottomSheet } from "../components/BottomSheet";
import { useLongPress } from "../lib/useLongPress";
import type { VoteEntry } from "../../shared/types";
import { Button, ErrorBox, FullScreenSpinner, Page, Section, Spinner, TopBar, cx, noAutofill } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { useToast } from "../lib/toast";
import { UserName } from "../components/Badges";

export function PostPage() {
  const { postId = "" } = useParams();
  const post = usePost(postId);
  const votes = useGivers(postId);
  const me = useCurrentUser();
  const remove = useDeletePost();
  const navigate = useNavigate();
  const archive = useArchivePost();
  const toast = useToast();
  const [reporting, setReporting] = useState(false);
  // il post come immagine per le storie (dalla 2.37.0)
  const [sharing, setSharing] = useState(false);
  const closeSharing = useCallback(() => setSharing(false), []);
  // modificare la descrizione (dalla 2.20.0): solo l'autore, nel riquadro del testo
  const edit = useEditPost();
  const [draft, setDraft] = useState<string | null>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (draft === null) return;
    const el = editorRef.current;
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo all'apertura
  }, [draft === null]);
  // segnalare l'aura data da qualcuno (dalla 2.19.0)
  const [reportingVote, setReportingVote] = useState<{ id: string; name: string } | null>(null);
  // dalla 2.30.0 niente bandierina nella riga (i numeri restano in colonna): pressione lunga sulla riga o «…» nel titolo
  const [pickingVote, setPickingVote] = useState(false);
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
        <TopBar large bell={false} title="Post" back="/" />
        <Page>
          <ErrorBox error={post.error} />
        </Page>
      </>
    );

  const p = post.data;
  const total = BigInt(p.auraTotal);
  const isAuthor = p.author.id === me.id;
  // l'aura degli altri si può segnalare (dalla 2.19.0): dispetti, accordi, quantità esagerate
  const canReportVote = (v: VoteEntry) => v.user.id !== me.id && v.value !== "0" && p.status === "open";
  const reportable = (votes.data ?? []).filter(canReportVote);
  const setArchived = (archived: boolean) =>
    archive.mutate(
      { postId: p.id, archived },
      {
        onSuccess: () =>
          toast({ message: archived ? "Post archiviato: ora lo vedi solo tu, nel profilo sotto «Archiviati»." : "Post rimesso nel profilo: lo vedono di nuovo tutti." }),
      },
    );

  const canEdit = isAuthor && p.status === "open" && !p.archived && !p.seasonClosed;
  // in attesa del sì sulle foto il testo serve, nel caso il post esca senza (dalla 2.23.0)
  const hasMedia = !!p.imageUrl && !p.awaiting;
  const draftEmpty = draft !== null && draft.trim() === "" && !hasMedia;
  const draftOffense = draft !== null ? offenseError(draft) : undefined;
  const saveDraft = () => {
    if (draft === null || draftEmpty) return;
    if (draft.trim() === p.body) return setDraft(null);
    edit.mutate({ postId: p.id, body: draft }, { onSuccess: () => (setDraft(null), toast({ message: "Descrizione aggiornata." })) });
  };
  const cancelEdit = () => {
    setDraft(null);
    edit.reset();
  };

  return (
    <>
      <TopBar large bell={false} title="Post" back="/" />
      <Page>
        {p.hidden && (
          <div role="status" className="mb-4 flex items-start gap-3 rounded-2xl bg-card p-4">
            <ArchiveIcon className="mt-0.5 size-5 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Post archiviato</p>
              <p className="text-base text-muted">Lo vedi solo tu. L'aura che ha portato resta, ma nessuno può darne altra.</p>
            </div>
          </div>
        )}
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
              p.awaiting ? (
              <>
                <HeroLabel>In attesa</HeroLabel>
                <p className={cx(heroNumberClass, "mt-1")}>⏳</p>
                <p className="mt-3 text-white/75">Esce quando chi è nel post decide su foto e video.</p>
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
            ))}
          </div>
        </Hero>

        <Section>
          <div className="space-y-4 rounded-2xl bg-card p-4">
            {draft !== null ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveDraft();
                }}
              >
                <div className={cx("relative rounded-2xl bg-fill transition-shadow focus-within:ring-2 focus-within:ring-brand/40", (draftEmpty || draftOffense) && "ring-2 ring-bad")}>
                  <textarea
                    {...noAutofill}
                    ref={editorRef}
                    aria-label="Descrizione del post"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") cancelEdit();
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveDraft();
                    }}
                    maxLength={LIMITS.postBodyMax}
                    placeholder={hasMedia ? "Aggiungi una descrizione (facoltativa)" : "Cosa è successo?"}
                    rows={4}
                    aria-invalid={draftEmpty}
                    className="block min-h-[7rem] w-full resize-none bg-transparent px-4 pt-3 pb-6 text-base leading-relaxed text-ink outline-none [field-sizing:content] placeholder:text-muted"
                  />
                  <span className="pointer-events-none absolute right-3.5 bottom-2 text-xs text-muted tabular-nums">
                    {draft.length}/{LIMITS.postBodyMax}
                  </span>
                </div>
                {draftOffense && <p className="mt-1.5 px-1 text-sm font-semibold text-bad-ink">{draftOffense}</p>}
                {draftEmpty && (
                  <p className="mt-1.5 px-1 text-sm text-bad-ink">
                    {p.awaiting ? "Scrivi cosa è successo: se le foto non vengono approvate, il post esce solo con il testo." : "Scrivi cosa è successo: il post non ha foto né video."}
                  </p>
                )}
                {edit.error && (
                  <div className="mt-2">
                    <ErrorBox error={edit.error} />
                  </div>
                )}
                <div className="mt-3 flex gap-2">
                  <Button type="button" variant="secondary" size="sm" className="flex-1" onClick={cancelEdit}>
                    Annulla
                  </Button>
                  <Button type="submit" size="sm" className="flex-1" loading={edit.isPending} disabled={draftEmpty || !!draftOffense}>
                    Salva
                  </Button>
                </div>
              </form>
            ) : (
              p.body && <p className="text-base leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{p.body}</p>
            )}
            <PostMedia post={p} />
            <MediaConsentBox post={p} />
            {p.status === "invalid" && <AuraSummary post={p} />}
            <GiveArea post={p} primary />
            <div className="border-t border-line pt-3">
              <ReactionBar post={p} wrap />
            </div>
          </div>
          {canShareStory(p, me.id) && (
            <Button variant="secondary" className="mt-3 w-full" onClick={() => setSharing(true)}>
              <ShareIcon className="size-5" />
              Condividi
            </Button>
          )}
        </Section>
        {sharing && <StorySheet post={p} me={me} onClose={closeSharing} />}

        {p.status !== "invalid" && !p.awaiting && (
          <Section
            title={p.status === "closed" ? "Chi ha votato cosa" : "Chi ha dato aura"}
            action={
              reportable.length > 0 && (
                <button type="button" aria-label="Segnala l'aura data da qualcuno" onClick={() => setPickingVote(true)} className="-my-2 -mr-2 grid size-11 place-items-center rounded-full text-muted hover:bg-fill">
                  <MoreIcon className="size-5" />
                </button>
              )
            }
          >
            {votes.isPending && <Spinner className="text-brand-ink" />}
            {votes.isError && <ErrorBox error={votes.error} />}
            {votes.data?.length === 0 && <p className="px-1 text-base text-muted">Ancora nessuno.</p>}
            {votes.data && votes.data.length > 0 && (
              <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                {votes.data.map((v) => (
                  <VoteRow key={v.user.id} vote={v} canReport={canReportVote(v)} onReport={() => setReportingVote({ id: v.user.id, name: v.user.displayName })} />
                ))}
              </div>
            )}
          </Section>
        )}

        <Comments post={p} canModerate={isAuthor} />

        {/* chi è nel post può togliere foto e video quando vuole, non il post (dalla 2.23.0) */}
        {p.canRemoveMedia && !isAuthor && (
          <Section>
            <RemoveMediaButton post={p} confirmText="Togliere foto e video da questo post? {n}, per tutti. Il post, i commenti e l'aura restano. Non si può annullare." />
          </Section>
        )}

        {isAuthor && (
          <Section>
            {(remove.error || archive.error) && (
              <div className="mb-2">
                <ErrorBox error={remove.error ?? archive.error} />
              </div>
            )}
            {/* modificare la descrizione (dalla 2.20.0): persone, foto e aura restano */}
            {canEdit && draft === null && (
              <Button variant="secondary" className="mb-2 w-full" onClick={() => setDraft(p.body)}>
                <PencilIcon className="size-5" />
                {p.body ? "Modifica descrizione" : "Aggiungi una descrizione"}
              </Button>
            )}
            {/* archiviare invece di eliminare (dalla 2.19.0): il post sparisce per gli altri, l'aura resta */}
            {!p.awaiting && (
              <Button variant="secondary" className="mb-2 w-full" loading={archive.isPending} onClick={() => setArchived(!p.hidden)}>
                <ArchiveIcon className="size-5" />
                {p.hidden ? "Rimetti nel profilo" : "Archivia post"}
              </Button>
            )}
            {/* l'autore può togliere foto e video dal suo post già uscito (dalla 2.23.0) */}
            {p.canRemoveMedia && <RemoveMediaButton post={p} confirmText="Togliere foto e video da questo post? {n}. Il post, i commenti e l'aura restano. Non si può annullare." />}
            <Button
              variant="danger"
              className="w-full"
              loading={remove.isPending}
              onClick={() => {
                const msg =
                  p.auraTotal !== "0"
                    ? `Eliminare il post? L'aura che ha portato a ${joinNames(p.people.map((u) => u.displayName))} viene tolta, insieme a commenti e reazioni. Non si può annullare.\n\nSe vuoi solo nasconderlo, archivialo: l'aura resta.`
                    : "Eliminare il post? Spariscono anche commenti e reazioni. Non si può annullare.\n\nSe vuoi solo nasconderlo, archivialo.";
                if (confirm(msg)) remove.mutate(p.id, { onSuccess: () => navigate("/", { replace: true }) });
              }}
            >
              Elimina post
            </Button>
          </Section>
        )}

        {/* segnalare un post (dalla 2.16.0): non il proprio */}
        {!isAuthor && (
          <div className="mt-2 flex justify-center">
            <button type="button" onClick={() => setReporting(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-semibold text-muted hover:bg-fill">
              <FlagIcon className="size-5" />
              Segnala il post
            </button>
          </div>
        )}
        {reporting && <ReportSheet kind="post" targetId={p.id} name={p.author.displayName} onClose={() => setReporting(false)} />}
        {pickingVote && (
          <BottomSheet title="Segnala l'aura di…" label="Segnala l'aura di qualcuno" onClose={() => setPickingVote(false)}>
            <ul className="overflow-hidden rounded-2xl bg-card">
              {reportable.map((v, i) => (
                <li key={v.user.id} className={i > 0 ? "border-t border-line" : undefined}>
                  <button
                    type="button"
                    onClick={() => {
                      setPickingVote(false);
                      setReportingVote({ id: v.user.id, name: v.user.displayName });
                    }}
                    className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fill"
                  >
                    <Avatar user={v.user} size={40} />
                    <span className="min-w-0 flex-1 truncate text-base font-semibold">
                      <UserName user={v.user} />
                    </span>
                    <AuraNumber value={v.value} signed colored className="text-lg" />
                  </button>
                </li>
              ))}
            </ul>
          </BottomSheet>
        )}
        {reportingVote && <ReportSheet kind="vote" targetId={reportingVote.id} postId={p.id} name={reportingVote.name} onClose={() => setReportingVote(null)} />}
      </Page>
    </>
  );
}

/**
 * Una riga di «Chi ha dato aura»: tocco = profilo, pressione lunga = segnala l'aura (dalla 2.30.0, al posto della
 * bandierina che spostava il numero e lasciava le colonne storte).
 */
function VoteRow({ vote: v, canReport, onReport }: { vote: VoteEntry; canReport: boolean; onReport: () => void }) {
  const press = useLongPress(() => canReport && onReport());
  return (
    <Link
      to={`/u/${v.user.id}`}
      {...(canReport ? press.handlers : {})}
      aria-description={canReport ? "Tieni premuto per segnalare l'aura" : undefined}
      style={{ WebkitTouchCallout: "none" }}
      className="flex min-h-14 min-w-0 items-center gap-3 px-4 py-3 select-none hover:bg-fill/60 active:bg-fill"
    >
      <Avatar user={v.user} size={36} />
      <span className="min-w-0 flex-1 font-semibold break-words">
        <UserName user={v.user} />
        {/* le reazioni della stessa persona (dalla 2.21.0) */}
        {v.reactions && v.reactions.length > 0 && (
          <span className="ml-1.5 font-normal" aria-label={`Reazioni: ${v.reactions.join(" ")}`}>
            {v.reactions.join(" ")}
          </span>
        )}
      </span>
      <AuraNumber value={v.value} signed colored className="max-w-[55%] text-right text-lg" />
    </Link>
  );
}
