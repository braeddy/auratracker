import { Fragment, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import { formatFull } from "../../shared/aura";
import { joinNames } from "../../shared/people";
import type { Post } from "../../shared/types";
import { usePostSeenOnScreen } from "../api/postSeen";
import { useGiveAura } from "../../common/posts";
import { useCurrentUser } from "../lib/currentUser";
import { timeAgo, useNow } from "../lib/time";
import { AuraNumber } from "./AuraNumber";
import { Avatar } from "./Avatar";
import { CommentIcon, SparkIcon } from "./icons";
import { PostMedia } from "./PostMedia";
import { ReactionBar } from "./ReactionBar";
import { Button, ErrorBox, cx } from "./ui";
import { AuraPicker, type VoteParse } from "./AuraPicker";
import { MediaConsentBox } from "./MediaConsent";
import { UserName } from "./Badges";

export const postLink = (post: Post) => `/p/${post.id}`;
export const profileLink = (userId: string) => `/u/${userId}`;
/** Puoi dare aura e non l'hai ancora fatto. */
export const canStillGive = (post: Post) => post.canGive && post.myAura === null;

const firstName = (name: string) => name.split(" ")[0]!;

/** Nomi brevi di chi riceve la tua aura su questo post («Marco», «Marco e Luca», «tutti e 3»). */
export function recipientsLabel(post: Post) {
  const recipients = post.people.filter((u) => post.recipientIds.includes(u.id));
  if (recipients.length > 2 && recipients.length === post.people.length) return `tutti e ${recipients.length}`;
  return joinNames(recipients.map((u) => firstName(u.displayName)));
}

/** Foto profilo delle persone del post: una sola, o le prime due sovrapposte (con «+N» se sono di più). */
function PeopleAvatars({ post, onDark }: { post: Post; onDark: boolean }) {
  const [first, second] = post.people;
  if (!second) {
    return (
      <Link to={profileLink(first!.id)} className="shrink-0">
        <Avatar user={first!} size={52} />
      </Link>
    );
  }
  const ring = onDark ? "ring-hero" : "ring-card";
  const more = post.people.length - 2;
  return (
    <span className="relative block size-[3.25rem] shrink-0">
      <Link to={profileLink(first!.id)} className="absolute top-0 left-0">
        <Avatar user={first!} size={36} className={cx("ring-2", ring)} />
      </Link>
      <Link to={profileLink(second.id)} className="absolute right-0 bottom-0">
        <Avatar user={second} size={36} className={cx("ring-2", ring)} />
      </Link>
      {more > 0 && (
        <span
          className={cx(
            "absolute -right-1.5 -bottom-1.5 grid min-w-6 place-items-center rounded-full bg-brand px-1 text-xs leading-6 font-bold text-white ring-2",
            ring,
          )}
        >
          +{more}
        </span>
      )}
    </span>
  );
}

/**
 * Chi riguarda il post (una o più persone) e chi l'ha scritto.
 * Con `linkNames={false}` (scheda del feed) i nomi non sono link: toccarli apre il post. Le foto profilo restano link.
 */
export function PostHeader({ post, onDark = false, linkNames = true }: { post: Post; onDark?: boolean; linkNames?: boolean }) {
  const now = useNow();
  const authorIn = post.people.some((u) => u.id === post.author.id);
  const sameUser = authorIn && post.people.length === 1;
  return (
    <header className="flex items-center gap-3">
      <PeopleAvatars post={post} onDark={onDark} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">
          {post.people.map((u, i) => (
            <Fragment key={u.id}>
              {i > 0 && (i === post.people.length - 1 ? " e " : ", ")}
              {linkNames ? <Link to={profileLink(u.id)}><UserName user={u} onDark={onDark} /></Link> : <UserName user={u} onDark={onDark} />}
            </Fragment>
          ))}
        </p>
        <p className={cx("text-sm", onDark ? "text-white/75" : "text-muted")}>
          {sameUser ? "su sé stesso" : <>da {linkNames ? <Link to={profileLink(post.author.id)}><UserName user={post.author} onDark={onDark} /></Link> : <UserName user={post.author} onDark={onDark} />}</>} ·{" "}
          {timeAgo(post.createdAt, now)}
          {/* descrizione cambiata dall'autore (dalla 2.20.0) */}
          {post.editedAt ? " · modificato" : null}
        </p>
      </div>
    </header>
  );
}

/** L'aura che il post ha portato finora. */
export function AuraSummary({ post }: { post: Post }) {
  if (post.status === "invalid") {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-fill p-3">
        <span className="text-[1.375rem]">🫠</span>
        <div className="min-w-0">
          <p className="font-semibold">Votazione non valida</p>
          <p className="text-sm text-muted">Post di prima della versione 1.0: troppo pochi voti, nessuna aura assegnata.</p>
        </div>
      </div>
    );
  }
  const total = BigInt(post.auraTotal);
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div className="min-w-0">
        <p className="text-sm text-muted">{total >= 0n ? "Aura guadagnata" : "Aura persa"}</p>
        <AuraNumber value={post.auraTotal} signed colored className="text-[1.75rem] leading-tight tracking-[-0.025em]" />
      </div>
      <p
        className="text-sm text-muted tabular-nums"
        title={post.result ? `min ${formatFull(post.result.min, true)} · max ${formatFull(post.result.max, true)}` : undefined}
      >
        {post.archived && post.status === "open"
          ? `da ${post.giversCount} ${post.giversCount === 1 ? "amico" : "amici"} · ricordo`
          : post.seasonClosed && post.status === "open"
          ? `da ${post.giversCount} ${post.giversCount === 1 ? "amico" : "amici"} · stagione finita`
          : post.status === "closed"
          ? `media di ${post.giversCount} voti (prima della 1.0)`
          : post.giversCount === 0
            ? "ancora da nessuno"
            : `da ${post.giversCount} ${post.giversCount === 1 ? "amico" : "amici"}`}
      </p>
    </div>
  );
}

/** La tua aura sul post (con Cambia / Togli) oppure il modulo per darla. */
export function GiveArea({ post, primary = false }: { post: Post; primary?: boolean }) {
  const me = useCurrentUser();
  const [editing, setEditing] = useState(false);
  const give = useGiveAura(post.id);
  if (post.archived) {
    return <p className="text-sm text-muted">📦 Ricordo di prima dell'azzeramento: quest'aura non conta più e non se ne può dare.</p>;
  }
  if (post.status !== "open") return null;
  // Post di una stagione finita (dalla 2.27.0): si vede, ma l'aura è già nei risultati della stagione.
  if (post.seasonClosed) {
    return <p className="text-sm text-muted">🏁 Post di una stagione finita: quest'aura è nei risultati della stagione e non si può più cambiare.</p>;
  }
  // Archiviato dall'autore (dalla 2.19.0) o in attesa del sì sulle foto (dalla 2.23.0): lo spiega già il riquadro.
  if (post.hidden || post.awaiting) return null;
  if (!post.canGive) {
    const multi = post.people.length > 1;
    if (post.people.some((u) => u.id === me.id)) {
      return (
        <p className="text-base text-muted">
          {multi ? "Ci sei anche tu: l'aura la danno gli amici di chi è nel post." : "È su di te: l'aura te la danno i tuoi amici."}
        </p>
      );
    }
    return <p className="text-base text-muted">Possono dare aura gli amici di {joinNames(post.people.map((u) => firstName(u.displayName)))}.</p>;
  }
  if (post.myAura !== null && !editing) {
    return (
      <div className="flex min-h-12 items-center justify-between gap-2 rounded-xl bg-fill px-4">
        <span className="min-w-0 text-base text-muted">
          La tua aura: <AuraNumber value={post.myAura} signed colored className="text-base" />
        </span>
        <span className="flex shrink-0">
          <button onClick={() => setEditing(true)} className="min-h-11 rounded-full px-2 text-[0.9375rem] font-semibold text-brand-ink">
            Cambia
          </button>
          <button
            onClick={() => give.mutate(null)}
            disabled={give.isPending}
            className="min-h-11 rounded-full px-2 text-[0.9375rem] font-semibold text-bad-ink disabled:opacity-50"
          >
            Togli
          </button>
        </span>
      </div>
    );
  }
  // Nel feed il modulo si apre solo a richiesta (nella pagina del post è già aperto).
  if (!primary && !editing) {
    return (
      <Button variant="dark" className="w-full" onClick={() => setEditing(true)}>
        <SparkIcon className="size-5" /> Dai aura a {recipientsLabel(post)}
      </Button>
    );
  }
  return (
    <GiveForm
      post={post}
      primary={primary}
      onDone={() => setEditing(false)}
      onCancel={post.myAura !== null || !primary ? () => setEditing(false) : undefined}
    />
  );
}

function GiveForm({ post, primary, onDone, onCancel }: { post: Post; primary: boolean; onDone: () => void; onCancel?: () => void }) {
  const give = useGiveAura(post.id);
  const [parsed, setParsed] = useState<VoteParse>(() => (post.myAura ? { ok: true, value: post.myAura } : { ok: false, error: null }));
  return (
    <form
      className="space-y-3"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        if (parsed.ok) give.mutate(parsed.value, { onSuccess: onDone });
      }}
    >
      <AuraPicker initial={post.myAura} onChange={setParsed} />
      {post.people.length > 1 && (
        <p className="text-sm text-muted">
          {post.recipientIds.length === post.people.length
            ? "La tua aura va a ciascuna persona del post."
            : `La tua aura va solo a chi è tuo amico: ${joinNames(post.people.filter((u) => post.recipientIds.includes(u.id)).map((u) => firstName(u.displayName)))}.`}
        </p>
      )}
      {give.error && <ErrorBox error={give.error} />}
      <div className={cx("grid gap-2", onCancel ? "grid-cols-2" : "grid-cols-1")}>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Annulla
          </Button>
        )}
        <Button type="submit" variant={primary ? "primary" : "dark"} disabled={!parsed.ok} loading={give.isPending}>
          {/* «Conferma» sia per dare sia per togliere (dalla 2.4.1): «Dai aura» o «Togli aura» è già scritto sopra */}
          Conferma
        </Button>
      </div>
    </form>
  );
}

/** Tocchi che restano a chi li riceve (foto, foto profilo, pulsanti, campi, video): non aprono il post. */
const KEEPS_TAP = "a, button, input, textarea, select, label, video, form, summary, [role='button'], [role='dialog']";

/** Scheda del post nel feed: un tocco in qualsiasi punto apre il post, tranne foto, foto profilo e controlli. */
export function PostCard({ post }: { post: Post }) {
  const link = postLink(post);
  const navigate = useNavigate();
  // rimasto sullo schermo abbastanza a lungo: le notifiche di questo post diventano lette (dalla 2.1.0)
  const ref = useRef<HTMLElement>(null);
  usePostSeenOnScreen(ref, post.id);
  const openPost = (e: MouseEvent<HTMLElement>) => {
    if (e.defaultPrevented || e.button !== 0) return;
    const target = e.target as HTMLElement;
    // fuori dalla scheda (es. la foto aperta a tutto schermo, che sta in un portale) o su un controllo: niente
    if (!e.currentTarget.contains(target) || target.closest(KEEPS_TAP)) return;
    // chi sta selezionando del testo non vuole cambiare pagina
    if (window.getSelection()?.toString()) return;
    if (e.metaKey || e.ctrlKey) window.open(link, "_blank");
    else navigate(link);
  };
  return (
    <article ref={ref} className="cursor-pointer rounded-2xl bg-card p-4" onClick={openPost}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <PostHeader post={post} linkNames={false} />
        </div>
        {canStillGive(post) && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn-soft px-2.5 py-1 text-sm font-semibold text-warn-ink">
            <SparkIcon className="size-4" /> Dai aura
          </span>
        )}
      </div>

      {/* Dalla 2.8.0 un post può avere solo la foto o il video. */}
      {post.body && (
        <Link to={link} className="mt-3 line-clamp-6 block text-base leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
          {post.body}
        </Link>
      )}
      <PostMedia post={post} />

      <div className="mt-4 space-y-3">
        {post.awaiting ? (
          <MediaConsentBox post={post} />
        ) : (
          <>
            <AuraSummary post={post} />
            <GiveArea post={post} />
          </>
        )}
      </div>

      <div className="mt-3 flex items-center gap-1 border-t border-line pt-3">
        <ReactionBar post={post} />
        <Link
          to={link}
          aria-label={post.commentCount > 0 ? `${post.commentCount} commenti` : "Commenta"}
          className="ml-auto inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[0.9375rem] font-semibold text-brand-ink active:bg-fill"
        >
          <CommentIcon className="size-5" />
          {post.commentCount > 0 && <span className="tabular-nums">{post.commentCount}</span>}
        </Link>
      </div>
    </article>
  );
}
