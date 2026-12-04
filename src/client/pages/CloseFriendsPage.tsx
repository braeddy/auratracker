import { useMemo, useState } from "react";
import { Link } from "react-router";
import type { UserPublic } from "../../shared/types";
import { useFriends, useSetCloseFriend } from "../api/friends";
import { FriendRow } from "../components/FriendRow";
import { SearchIcon, StarIcon } from "../components/icons";
import { EmptyState, ErrorBox, Page, Section, Spinner, TopBar, cx, inputClass, noAutofill } from "../components/ui";
import { useToast } from "../lib/toast";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function StarToggle({ user, on }: { user: UserPublic; on: boolean }) {
  const set = useSetCloseFriend();
  const toast = useToast();
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Togli ${user.displayName} dagli amici stretti` : `Metti ${user.displayName} negli amici stretti`}
      onClick={() => set.mutate({ userId: user.id, close: !on }, { onError: (e) => toast({ message: e.message }) })}
      className={cx(
        "grid size-11 shrink-0 place-items-center rounded-full transition duration-300 ease-spring active:scale-90",
        on ? "bg-info-soft text-info-ink" : "text-muted active:bg-fill",
      )}
    >
      <StarIcon className="size-6" fill={on ? "currentColor" : "none"} />
    </button>
  );
}

/**
 * Amici stretti (dalla 2.10.0): la tua lista privata. Nessuno sa se è nella lista di un altro.
 * I post «Solo amici stretti» li vedono le persone del post e, tra gli amici di quelle persone, solo quelli della tua lista.
 */
export function CloseFriendsPage() {
  const friends = useFriends();
  const [q, setQ] = useState("");
  const close = useMemo(() => new Set(friends.data?.closeIds ?? []), [friends.data]);
  // In ordine alfabetico (non prima gli scelti: toccando la stella la riga saltava via da sotto il dito).
  const list = useMemo(
    () => [...(friends.data?.friends ?? [])].sort((a, b) => a.displayName.localeCompare(b.displayName, "it")),
    [friends.data],
  );
  const term = norm(q.trim().replace(/^@/, ""));
  const shown = term ? list.filter((u) => norm(u.displayName).includes(term) || norm(u.username).includes(term)) : list;

  return (
    <>
      <TopBar title="Amici stretti" back="/amici" />
      <Page>
        <div className="mb-5 flex items-start gap-3 rounded-2xl bg-info-soft p-4 text-info-ink">
          <StarIcon className="mt-0.5 size-6 shrink-0" fill="currentColor" />
          <p className="text-[0.9375rem] leading-snug">
            Quando pubblichi con <b>Solo amici stretti</b>, il post lo vedono le persone del post e, tra i loro amici, solo quelli che hai
            scelto qui. La lista la vedi solo tu.
          </p>
        </div>

        {friends.isPending && <Spinner className="text-brand-ink" />}
        {friends.isError && <ErrorBox error={friends.error} onRetry={() => void friends.refetch()} />}
        {friends.data && list.length === 0 && (
          <EmptyState emoji="🤝" title="Ancora nessun amico">
            Negli amici stretti puoi mettere solo i tuoi amici.{" "}
            <Link to="/amici" className="font-semibold text-brand-ink">
              Trova amici
            </Link>
          </EmptyState>
        )}
        {friends.data && list.length > 0 && (
          <Section title={close.size ? `Scelti · ${close.size} su ${list.length}` : `I tuoi amici · ${list.length}`}>
            {list.length > 6 && (
              <div className="relative mb-3">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  {...noAutofill}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Cerca tra i tuoi amici"
                  aria-label="Cerca tra i tuoi amici"
                  enterKeyHint="search"
                  className={cx(inputClass, "h-12 rounded-full border-transparent bg-card pl-11 [&::-webkit-search-cancel-button]:hidden")}
                />
              </div>
            )}
            {shown.length === 0 ? (
              <p className="px-1 text-base text-muted">Nessun amico con «{q.trim()}».</p>
            ) : (
              <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                {shown.map((u) => (
                  <FriendRow key={u.id} user={u} action={<StarToggle user={u} on={close.has(u.id)} />} />
                ))}
              </div>
            )}
          </Section>
        )}
      </Page>
    </>
  );
}
