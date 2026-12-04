import { Link } from "react-router";
import { formatCompact, formatFull } from "../../shared/aura";
import { joinNames } from "../../shared/people";
import type { Post } from "../../shared/types";
import { StarIcon, VideoIcon } from "./icons";
import { cx } from "./ui";

/**
 * Griglia dei post del profilo, come su Instagram: tre colonne di riquadri quadrati.
 * Foto e video riempiono il riquadro (solo qui: nel feed e nel post tengono le loro proporzioni),
 * i post senza media mostrano l'inizio del testo. In basso l'aura che il post ha portato.
 * Un tocco apre il post. Ogni riquadro ha angoli e bordo suoi, con un po' di spazio in mezzo:
 * con le foto attaccate tre immagini sembravano una sola foto lunga.
 */
export function PostGrid({ posts, by }: { posts: Post[]; by: "about" | "author" }) {
  return (
    <ul className="grid grid-cols-3 gap-1.5">
      {posts.map((post) => (
        <li key={post.id} className="animate-rise-in">
          <PostTile post={post} by={by} />
        </li>
      ))}
    </ul>
  );
}

function PostTile({ post, by }: { post: Post; by: "about" | "author" }) {
  // Nella scheda «Scritti» conta su chi è il post, in «Su …» chi l'ha scritto.
  const first = (name: string) => name.split(" ")[0]!;
  const authorIn = post.people.some((u) => u.id === post.author.id);
  const otherLabel =
    by === "author"
      ? `su ${joinNames(post.people.map((u) => first(u.displayName)))}`
      : authorIn && post.people.length === 1
        ? "da sé"
        : `da ${first(post.author.displayName)}`;
  const total = BigInt(post.auraTotal);
  const kind = post.mediaType === "video" ? "Video" : post.imageUrl ? "Foto" : "Post";
  const excerpt = post.body ? `: ${post.body.slice(0, 80).replace(/[.!?…\s]+$/, "")}` : "";
  const label = `${kind} ${otherLabel}${post.closeFriends ? " (solo amici stretti)" : ""}${excerpt}. ${formatFull(total, true)} aura`;

  return (
    <Link
      to={`/p/${post.id}`}
      aria-label={label}
      className="group relative block aspect-square overflow-hidden rounded-xl bg-fill outline-offset-[-3px] transition-opacity active:opacity-80"
    >
      {post.imageUrl && post.mediaType === "video" ? (
        // #t=0.1 fa mostrare a iOS il primo fotogramma come anteprima
        <video
          src={`${post.imageUrl}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          aria-hidden
          tabIndex={-1}
          className="pointer-events-none size-full bg-black object-cover"
        />
      ) : post.imageUrl ? (
        <img src={post.imageUrl} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 ease-spring group-hover:scale-[1.03]" />
      ) : (
        <div className="flex size-full flex-col bg-card p-2.5 pb-9">
          <span className={cx("truncate text-xs font-semibold text-muted", post.closeFriends && "pr-7")}>{otherLabel}</span>
          <p
            className={cx(
              "text-[0.8125rem] leading-snug font-medium text-ink [overflow-wrap:anywhere] sm:line-clamp-6 sm:text-sm",
              // con la stella in alto a destra il testo parte un po' più in basso, per non finirci sotto
              post.closeFriends ? "mt-2.5 line-clamp-2" : "mt-1 line-clamp-4",
            )}
          >
            {post.body}
          </p>
        </div>
      )}

      {/* bordo sopra la foto: un'immagine scura non si confonde con lo sfondo né con la vicina */}
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-line ring-inset" />

      {/* In alto a destra: la stella dei post «solo amici stretti» (dalla 2.10.1) e, per i video, la videocamera. */}
      {(post.closeFriends || (post.mediaType === "video" && post.imageUrl)) && (
        <span aria-hidden className="absolute top-1.5 right-1.5 flex gap-1">
          {post.closeFriends && (
            <span className="grid size-7 place-items-center rounded-full bg-info-soft text-info-ink shadow-[0_1px_4px_rgb(0_0_0/0.25)]">
              <StarIcon className="size-4" fill="currentColor" />
            </span>
          )}
          {post.mediaType === "video" && post.imageUrl && (
            <span className="grid size-7 place-items-center rounded-full bg-black/45 text-white">
              <VideoIcon className="size-4" />
            </span>
          )}
        </span>
      )}

      <span
        className={cx(
          "absolute bottom-1.5 left-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-full px-2 py-0.5 text-xs font-extrabold tabular-nums",
          total > 0n ? "bg-up-soft text-up-ink" : total < 0n ? "bg-down-soft text-down-ink" : "bg-fill-strong text-muted",
        )}
      >
        {formatCompact(total, true)}
      </span>
    </Link>
  );
}
