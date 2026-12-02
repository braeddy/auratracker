import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { groupSchema, inviteCodeSchema, LIMITS } from "../../shared/schemas";
import { useCreateGroup, useInvitePreview, useJoinGroup } from "../api/groups";
import { Button, Card, ErrorBox, Field, FullScreenSpinner, TextArea, TopBar, cx } from "../components/ui";

const EMOJIS = ["✨", "🔥", "👑", "💀", "😂", "🤡", "🍕", "🍻", "⚽", "🎮", "🎉", "🏖️", "🎓", "💼", "🏠", "🚀", "🦄", "🐐"];

export function CreateGroupPage() {
  const create = useCreateGroup();
  const navigate = useNavigate();
  const [emoji, setEmoji] = useState("✨");
  const [desc, setDesc] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const parsed = groupSchema.safeParse({ name: fd.get("name"), description: desc, emoji });
    if (!parsed.success) {
      const out: Record<string, string> = {};
      for (const i of parsed.error.issues) out[String(i.path[0])] ??= i.message;
      return setErrors(out);
    }
    setErrors({});
    create.mutate(parsed.data, { onSuccess: (g) => navigate(`/g/${g.id}/impostazioni?nuovo=1`, { replace: true }) });
  }

  return (
    <>
      <TopBar title="Nuovo gruppo" back="/" />
      <main className="px-safe py-4">
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          <div>
            <span className="mb-2 block text-sm font-semibold text-ink-300">Emoji del gruppo</span>
            <div className="grid grid-cols-6 gap-2">
              {EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEmoji(em)}
                  aria-pressed={emoji === em}
                  aria-label={`Emoji ${em}`}
                  className={cx(
                    "grid aspect-square place-items-center rounded-2xl text-2xl transition active:scale-90",
                    emoji === em ? "bg-aura-500/25 ring-2 ring-aura-400" : "bg-ink-850 ring-1 ring-ink-700",
                  )}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
          <Field label="Nome" name="name" maxLength={LIMITS.groupNameMax} placeholder="Es. I soliti del venerdì" error={errors.name} />
          <TextArea
            label="Descrizione (facoltativa)"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            maxLength={LIMITS.groupDescriptionMax}
            counter={`${desc.length}/${LIMITS.groupDescriptionMax}`}
            error={errors.description}
          />
          {create.error && <ErrorBox error={create.error} />}
          <Button type="submit" className="w-full" loading={create.isPending}>
            Crea gruppo
          </Button>
        </form>
      </main>
    </>
  );
}

export function JoinWithCodePage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string>();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = inviteCodeSchema.safeParse(new FormData(e.currentTarget).get("code"));
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    navigate(`/join/${parsed.data}`);
  }

  return (
    <>
      <TopBar title="Unisciti a un gruppo" back="/" />
      <main className="px-safe py-6">
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field
            label="Codice invito"
            name="code"
            placeholder="ABCD2345"
            maxLength={10}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            className="[&_input]:text-center [&_input]:font-mono [&_input]:text-2xl [&_input]:tracking-[0.3em] [&_input]:uppercase"
            error={error}
          />
          <Button type="submit" className="w-full">
            Continua
          </Button>
        </form>
      </main>
    </>
  );
}

export function InvitePage() {
  const { code = "" } = useParams();
  const preview = useInvitePreview(code.toUpperCase());
  const join = useJoinGroup();
  const navigate = useNavigate();

  if (preview.isPending) return <FullScreenSpinner />;

  return (
    <>
      <TopBar title="Invito" back="/" />
      <main className="px-safe py-6">
        {preview.isError ? (
          <ErrorBox error={preview.error} />
        ) : (
          <Card className="animate-rise p-6 text-center">
            <div className="mx-auto mb-3 grid size-20 place-items-center rounded-3xl bg-ink-800 text-5xl">{preview.data.group.emoji}</div>
            <p className="text-sm text-ink-400">Sei stato invitato in</p>
            <h2 className="text-2xl font-black">{preview.data.group.name}</h2>
            {preview.data.group.description && <p className="mt-2 text-sm text-ink-300">{preview.data.group.description}</p>}
            <p className="mt-2 text-xs text-ink-400">
              {preview.data.group.memberCount} {preview.data.group.memberCount === 1 ? "membro" : "membri"}
            </p>
            {join.error && (
              <div className="mt-4">
                <ErrorBox error={join.error} />
              </div>
            )}
            {preview.data.alreadyMember ? (
              <Button className="mt-6 w-full" onClick={() => navigate(`/g/${preview.data.group.id}`, { replace: true })}>
                Fai già parte del gruppo · Apri
              </Button>
            ) : (
              <Button
                className="mt-6 w-full"
                variant="gold"
                loading={join.isPending}
                onClick={() => join.mutate(code.toUpperCase(), { onSuccess: (g) => navigate(`/g/${g.id}`, { replace: true }) })}
              >
                Entra nel gruppo
              </Button>
            )}
          </Card>
        )}
      </main>
    </>
  );
}
