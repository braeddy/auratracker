import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { groupSchema, inviteCodeSchema, LIMITS } from "../../shared/schemas";
import { useCreateGroup, useInvitePreview, useJoinGroup } from "../api/groups";
import { Button, ErrorBox, Field, FullScreenSpinner, Page, TextArea, TopBar, cx } from "../components/ui";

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
      <Page>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-4 rounded-2xl bg-card p-4">
          <div>
            <span className="mb-1.5 block text-base font-semibold">Emoji del gruppo</span>
            <div className="flex flex-wrap gap-1.5">
              {EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEmoji(em)}
                  aria-pressed={emoji === em}
                  aria-label={`Emoji ${em}`}
                  className={cx(
                    "grid size-11 place-items-center rounded-full text-[1.375rem] transition active:scale-90",
                    emoji === em ? "bg-brand-soft ring-2 ring-brand" : "bg-ink/[.07]",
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
          </div>
          {create.error && <ErrorBox error={create.error} />}
          <Button type="submit" className="w-full" loading={create.isPending}>
            Crea gruppo
          </Button>
        </form>
      </Page>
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
      <Page>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="rounded-2xl bg-card p-4">
          <Field
            label="Codice invito"
            name="code"
            placeholder="ABCD2345"
            maxLength={10}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            hint="Te l'ha mandato chi ti ha invitato: 8 lettere e numeri."
            className="[&_input]:h-16 [&_input]:text-center [&_input]:text-[1.75rem] [&_input]:font-extrabold [&_input]:tracking-[0.2em] [&_input]:uppercase"
            error={error}
          />
          </div>
          <Button type="submit" className="w-full">
            Continua
          </Button>
        </form>
      </Page>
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
      <Page>
        {preview.isError ? (
          <ErrorBox error={preview.error} />
        ) : (
          <section className="hero-surface animate-rise-in rounded-3xl p-5 pt-6 text-center">
            <div className="mx-auto mb-3 grid size-20 place-items-center rounded-3xl bg-white/10 text-[2.75rem]">{preview.data.group.emoji}</div>
            <p className="text-base text-white/75">Ti hanno invitato in</p>
            <h2 className="text-[1.75rem] leading-tight font-extrabold tracking-[-0.025em] text-balance">{preview.data.group.name}</h2>
            {preview.data.group.description && <p className="mt-2 text-base text-white/75">{preview.data.group.description}</p>}
            <p className="mt-2 text-sm text-white/75">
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
                loading={join.isPending}
                onClick={() => join.mutate(code.toUpperCase(), { onSuccess: (g) => navigate(`/g/${g.id}`, { replace: true }) })}
              >
                Entra nel gruppo
              </Button>
            )}
          </section>
        )}
      </Page>
    </>
  );
}
