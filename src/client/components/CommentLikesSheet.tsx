import { Link } from "react-router";
import { useCommentLikes } from "../../common/social";
import { Avatar } from "./Avatar";
import { UserName } from "./Badges";
import { BottomSheet } from "./BottomSheet";
import { ErrorBox, Spinner } from "./ui";

/** Chi ha messo «mi piace» a un commento (dalla 2.30.0): si apre tenendo premuto il cuore. */
export function CommentLikesSheet({ commentId, onClose }: { commentId: string; onClose: () => void }) {
  const likes = useCommentLikes(commentId);

  return (
    <BottomSheet title="❤️ Piace a" label="A chi piace" onClose={onClose}>
      {likes.isPending && <Spinner className="text-brand-ink" />}
      {likes.isError && <ErrorBox error={likes.error} onRetry={() => void likes.refetch()} />}
      {likes.data?.length === 0 && <p className="pb-2 text-base text-muted">Ancora a nessuno.</p>}
      {likes.data && likes.data.length > 0 && (
        <ul className="overflow-hidden rounded-2xl bg-card">
          {likes.data.map((u, i) => (
            <li key={u.id} className={i > 0 ? "border-t border-line" : undefined}>
              <Link to={`/u/${u.id}`} onClick={onClose} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-fill">
                <Avatar user={u} size={40} />
                <span className="min-w-0 flex-1 truncate text-base">
                  <span className="font-semibold">
                    <UserName user={u} />
                  </span>{" "}
                  <span className="text-muted">@{u.username}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </BottomSheet>
  );
}
