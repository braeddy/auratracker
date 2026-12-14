import type { ReactNode } from "react";
import { Link } from "react-router";
import type { UserPublic } from "../../shared/types";
import { Avatar } from "./Avatar";
import { ChevronRightIcon } from "./icons";
import { UserName } from "./Badges";

/** Riga di una persona con la sua foto profilo: tocca per aprire il profilo. `detail` prende il posto dell'@username. */
export function FriendRow({ user, action, detail }: { user: UserPublic; action?: ReactNode; detail?: ReactNode }) {
  return (
    <div className="flex min-h-16 items-center gap-3 px-4 py-3">
      <Link to={`/u/${user.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar user={user} size={48} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words"><UserName user={user} /></span>
          <span className="block text-sm text-muted">{detail ?? `@${user.username}`}</span>
        </span>
      </Link>
      {action ?? <ChevronRightIcon className="size-5 shrink-0 text-muted" />}
    </div>
  );
}
