import { useQuery } from "@tanstack/react-query";
import type { Post, UserPublic } from "../../shared/types";
import { get } from "../api/client";
import { Avatar } from "./Avatar";
import { Spinner } from "./ui";

/** Elenco di chi deve ancora votare: solo i nomi, i voti restano segreti. */
export function PendingVoters({ post }: { post: Post }) {
  const q = useQuery({
    // votersCount nella chiave: l'elenco si aggiorna appena qualcuno vota
    queryKey: ["post", post.id, "pending", post.votersCount],
    queryFn: ({ signal }) => get<{ users: UserPublic[] }>(`/posts/${post.id}/pending`, signal).then((r) => r.users),
  });
  if (q.isPending) return <Spinner className="text-brand-ink" />;
  if (q.isError) return <p className="text-sm text-bad-ink">Non riesco a caricare l'elenco. Riprova tra poco.</p>;
  if (q.data.length === 0) return <p className="text-sm text-muted">Hanno votato tutti 🎉</p>;
  return (
    <div>
      <p className="mb-2 text-sm text-muted">Devono ancora votare:</p>
      <ul className="flex flex-wrap gap-1.5">
        {q.data.map((u) => (
          <li key={u.id} className="flex h-9 items-center gap-2 rounded-full bg-ink/[.07] pr-3 pl-1 text-sm font-semibold">
            <Avatar user={u} size={28} />
            {u.displayName}
          </li>
        ))}
      </ul>
    </div>
  );
}
