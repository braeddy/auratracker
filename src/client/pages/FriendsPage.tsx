import { useEffect, useState } from "react";
import { joinNames } from "../../shared/people";
import type { FriendSuggestion } from "../../shared/types";
import { readHiddenSuggestions, saveHiddenSuggestions, useFriends, useFriendSuggestions, useUserSearch } from "../../common/friends";
import { FriendRow } from "../components/FriendRow";
import { CloseIcon } from "../components/icons";
import { FriendAction } from "../components/FriendAction";
import { ShareAppRow } from "../components/ShareApp";
import { EmptyState, ErrorBox, Page, RowList, Section, Spinner, TopBar, cx, inputClass, noAutofill } from "../components/ui";

const SHOWN_AT_FIRST = 5;

/** Perché te lo suggeriamo: gli amici in comune (con qualche nome). */
function reason(s: FriendSuggestion) {
  const names = s.mutualFriends.map((u) => u.displayName.split(" ")[0]!);
  const others = s.mutualCount - names.length;
  if (others > 0) names.push(others === 1 ? "un altro" : `altri ${others}`);
  return `In comune: ${joinNames(names)}`;
}

/** «Persone che potresti conoscere» (dalla 1.8.0): amici di amici. */
function Suggestions() {
  const suggestions = useFriendSuggestions();
  const [hidden, setHidden] = useState(readHiddenSuggestions);
  const [all, setAll] = useState(false);
  const list = (suggestions.data ?? []).filter((s) => !hidden.includes(s.user.id));
  if (list.length === 0) return null;
  const hide = (id: string) => {
    const next = [...hidden, id].slice(-200);
    setHidden(next);
    saveHiddenSuggestions(next);
  };
  const shown = all ? list : list.slice(0, SHOWN_AT_FIRST);
  return (
    <Section title="Persone che potresti conoscere">
      <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
        {shown.map((s) => (
          <FriendRow
            key={s.user.id}
            user={s.user}
            detail={reason(s)}
            action={
              <span className="flex shrink-0 items-center">
                <button
                  type="button"
                  aria-label={`Non suggerire più ${s.user.displayName}`}
                  onClick={() => hide(s.user.id)}
                  className="-mr-1 grid size-10 place-items-center rounded-full text-muted transition active:scale-95 active:bg-fill"
                >
                  <CloseIcon className="size-[1.125rem]" />
                </button>
                <FriendAction user={s.user} status="none" />
              </span>
            }
          />
        ))}
      </div>
      {list.length > SHOWN_AT_FIRST && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 min-h-11 px-1 font-semibold text-brand-ink">
          {all ? "Mostra meno" : `Mostra altri ${list.length - SHOWN_AT_FIRST}`}
        </button>
      )}
    </Section>
  );
}

export function FriendsPage() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const search = useUserSearch(term);
  const friends = useFriends();
  const searching = term.trim().replace(/^@/, "").length >= 2;

  return (
    <>
      <TopBar large title="Amici" />
      <Page className="pt-0">
        <Section>
          <label htmlFor="cerca-utenti" className="sr-only">
            Cerca persone
          </label>
          <div className="relative">
            <input
              id="cerca-utenti"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cerca per nome o @username"
              {...noAutofill}
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="search"
              className={cx(inputClass, "h-13 rounded-full border-transparent bg-card pr-12 pl-5 [&::-webkit-search-cancel-button]:hidden")}
            />
            {q && (
              <button onClick={() => setQ("")} aria-label="Cancella la ricerca" className="absolute top-1 right-1 grid size-11 place-items-center rounded-full text-muted">
                <CloseIcon className="size-5" />
              </button>
            )}
          </div>
        </Section>

        {!searching && (
          <Section>
            <RowList>
              <ShareAppRow detail="Con il tuo link ti aggiungono subito" />
            </RowList>
          </Section>
        )}

        {searching ? (
          <Section title="Risultati">
            {search.isPending && <Spinner className="text-brand-ink" />}
            {search.isError && <ErrorBox error={search.error} />}
            {search.data?.length === 0 && <p className="px-1 text-base text-muted">Nessuno trovato con «{term.trim()}».</p>}
            {search.data && search.data.length > 0 && (
              <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                {search.data.map((r) => (
                  <FriendRow key={r.user.id} user={r.user} action={<FriendAction user={r.user} status={r.status} />} />
                ))}
              </div>
            )}
          </Section>
        ) : (
          <>
            {friends.isPending && <Spinner className="text-brand-ink" />}
            {friends.isError && <ErrorBox error={friends.error} onRetry={() => void friends.refetch()} />}
            {friends.data && friends.data.incoming.length > 0 && (
              <Section title={`Richieste ricevute · ${friends.data.incoming.length}`}>
                <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                  {friends.data.incoming.map((u) => (
                    <FriendRow key={u.id} user={u} action={<FriendAction user={u} status="incoming" />} />
                  ))}
                </div>
              </Section>
            )}
            {friends.data && <Suggestions />}
            {friends.data && (
              <Section title={friends.data.friends.length ? `I tuoi amici · ${friends.data.friends.length}` : "I tuoi amici"}>
                {friends.data.friends.length === 0 ? (
                  <EmptyState emoji="🤝" title="Ancora nessun amico">
                    Cerca qualcuno qui sopra e mandagli una richiesta: nella Home vedrai i post che lo riguardano e potrai dargli aura.
                  </EmptyState>
                ) : (
                  <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                    {friends.data.friends.map((u) => (
                      <FriendRow key={u.id} user={u} action={<FriendAction user={u} status="friends" />} />
                    ))}
                  </div>
                )}
              </Section>
            )}
            {friends.data && friends.data.outgoing.length > 0 && (
              <Section title="Richieste inviate">
                <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                  {friends.data.outgoing.map((u) => (
                    <FriendRow key={u.id} user={u} action={<FriendAction user={u} status="outgoing" />} />
                  ))}
                </div>
              </Section>
            )}
          </>
        )}
      </Page>
    </>
  );
}
