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
  if (q.isPending) return <Spinner className="text-aura-400" />;
  if (q.isError) return <p className="text-xs text-minus">Impossibile caricare l'elenco.</p>;
  if (q.data.length === 0) return <p className="text-xs text-ink-400">Hanno votato tutti 🎉</p>;
  return (
    <div>
      <p className="mb-1.5 text-xs font-bold text-ink-400">Devono ancora votare:</p>
      <ul className="flex flex-wrap gap-1.5">
        {q.data.map((u) => (
          <li key={u.id} className="flex items-center gap-1.5 rounded-full bg-ink-800 py-1 pr-2.5 pl-1 text-xs font-semibold">
            <Avatar user={u} size={20} />
            {u.displayName}
          </li>
        ))}
      </ul>
    </div>
  );
}
