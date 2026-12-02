import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { LIMITS } from "../../shared/schemas";
import { useMembers } from "../api/groups";
import { useCreatePost } from "../api/posts";
import { Avatar } from "../components/Avatar";
import { Button, ErrorBox, Spinner, TextArea, TopBar, cx } from "../components/ui";
import { VoteInput, type VoteParse } from "../components/VoteInput";
import { useCurrentUser } from "../lib/currentUser";
import { useGroupContext } from "./GroupLayout";

export function NewPostPage() {
  const { group } = useGroupContext();
  const me = useCurrentUser();
  const members = useMembers(group.id);
  const create = useCreatePost(group.id);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [target, setTarget] = useState<string | null>(params.get("membro"));
  const [body, setBody] = useState("");
  const [vote, setVote] = useState<VoteParse>({ ok: false, error: null });
  const [touched, setTouched] = useState(false);

  const errors = {
    target: !target ? "Scegli il membro interessato." : undefined,
    body: !body.trim() ? "Racconta cosa è successo." : undefined,
    vote: !vote.ok ? (vote.error ?? "Inserisci il tuo voto.") : undefined,
  };
  const valid = !errors.target && !errors.body && !errors.vote;

  return (
    <>
      <TopBar title="Nuovo post" subtitle={`${group.emoji} ${group.name}`} back={`/g/${group.id}`} />
      <main className="px-safe py-4">
        <form
          className="space-y-6"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (!valid || !vote.ok) return;
            create.mutate(
              { targetUserId: target!, body: body.trim(), proposedValue: vote.value },
              { onSuccess: () => navigate(`/g/${group.id}`, { replace: true }) },
            );
          }}
        >
          <section>
            <h2 className="mb-2 text-sm font-semibold text-ink-300">Chi riguarda?</h2>
            {members.isPending ? (
              <Spinner className="text-aura-400" />
            ) : members.isError ? (
              <ErrorBox error={members.error} />
            ) : (
              <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 py-1">
                {members.data.map((m) => (
                  <button
                    key={m.user.id}
                    type="button"
                    onClick={() => setTarget(m.user.id)}
                    aria-pressed={target === m.user.id}
                    className={cx(
                      "flex w-20 shrink-0 snap-start flex-col items-center gap-1 rounded-2xl p-2 transition active:scale-95",
                      target === m.user.id ? "bg-aura-500/20 ring-2 ring-aura-400" : "bg-ink-850 ring-1 ring-ink-700",
                    )}
                  >
                    <Avatar user={m.user} size={44} />
                    <span className="w-full truncate text-center text-xs font-bold">{m.user.id === me.id ? "Io" : m.user.displayName.split(" ")[0]}</span>
                  </button>
                ))}
              </div>
            )}
            {touched && errors.target && <p className="mt-1 text-sm text-minus">{errors.target}</p>}
            {target === me.id && <p className="mt-1 text-xs text-ink-400">Post su te stesso: non puoi votarlo, decideranno gli altri.</p>}
          </section>

          <TextArea
            label="Cosa è successo?"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={LIMITS.postBodyMax}
            counter={`${body.length}/${LIMITS.postBodyMax}`}
            placeholder="Es. Ha offerto da bere a tutto il locale 🍻"
            error={touched ? errors.body : undefined}
            rows={4}
          />

          <section>
            <h2 className="mb-2 text-sm font-semibold text-ink-300">{target === me.id ? "Quanta aura proponi?" : "Il tuo voto (quanta aura?)"}</h2>
            <VoteInput onChange={setVote} />
            {touched && !vote.ok && !vote.error && <p className="text-sm text-minus">{errors.vote}</p>}
          </section>

          {create.error && <ErrorBox error={create.error} />}
          <Button type="submit" className="w-full" loading={create.isPending}>
            Pubblica e apri la votazione
          </Button>
          <p className="text-center text-xs text-ink-400">La votazione resta aperta 24 ore o finché non votano tutti.</p>
        </form>
      </main>
    </>
  );
}
