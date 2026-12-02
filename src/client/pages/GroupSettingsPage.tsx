import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { groupSchema, LIMITS } from "../../shared/schemas";
import { useMembers, useRegenerateInvite, useRemoveMember, useSetRole, useUpdateGroup } from "../api/groups";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { CopyIcon, ShareIcon } from "../components/icons";
import { Button, ErrorBox, Field, Notice, Page, Section, Spinner, TopBar } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { copyText, shareOrCopy } from "../lib/share";
import { useToast } from "../lib/toast";
import { useGroupContext } from "./GroupLayout";

export function GroupSettingsPage() {
  const { group } = useGroupContext();
  const me = useCurrentUser();
  const [params] = useSearchParams();
  const isAdmin = group.role === "admin";
  const members = useMembers(group.id);
  const regen = useRegenerateInvite(group.id);
  const setRole = useSetRole(group.id);
  const remove = useRemoveMember(group.id);
  const navigate = useNavigate();
  const toast = useToast();

  const link = `${location.origin}/join/${group.inviteCode}`;

  return (
    <>
      <TopBar title="Impostazioni del gruppo" subtitle={`${group.emoji} ${group.name}`} back={`/g/${group.id}`} />
      <Page>
        {params.get("nuovo") && (
          <div className="mb-6">
            <Notice icon={<span className="text-[1.25rem] leading-none">🎉</span>}>Gruppo creato! Ora invita i tuoi amici con il codice o il link.</Notice>
          </div>
        )}

        <Section title="Invita amici">
          <div className="rounded-2xl bg-card p-4">
            <p className="text-sm text-muted">Codice invito</p>
            <p className="my-2 text-center text-[2.25rem] font-extrabold tracking-[0.18em] text-brand-ink tabular-nums">{group.inviteCode}</p>
            <p className="truncate text-center text-sm text-muted">{link}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={async () => toast({ message: (await copyText(link)) ? "Link copiato" : "Non sono riuscito a copiare il link" })}>
                <CopyIcon className="size-5" /> Copia
              </Button>
              <Button
                onClick={async () => {
                  const r = await shareOrCopy({
                    title: `Unisciti a ${group.name} su AuraTracker`,
                    text: `Entra nel gruppo "${group.name}" con il codice ${group.inviteCode}`,
                    url: link,
                  });
                  if (r === "copied") toast({ message: "Link copiato" });
                }}
              >
                <ShareIcon className="size-5" /> Condividi
              </Button>
            </div>
            {isAdmin && (
              <button
                className="mt-3 min-h-11 w-full rounded-full text-[0.9375rem] font-semibold text-brand-ink active:bg-fill disabled:opacity-50"
                disabled={regen.isPending}
                onClick={() => {
                  if (confirm("Cambiare il codice? Quello attuale e il link smetteranno di funzionare.")) regen.mutate(undefined, { onSuccess: () => toast({ message: "Nuovo codice pronto" }) });
                }}
              >
                Cambia codice
              </button>
            )}
          </div>
        </Section>

        {isAdmin && <EditGroupSection />}

        <Section title={members.data ? `Membri · ${members.data.length}` : "Membri"}>
          {members.isPending && <Spinner className="text-brand-ink" />}
          {members.isError && <ErrorBox error={members.error} />}
          {(setRole.error || remove.error) && (
            <div className="mb-2">
              <ErrorBox error={setRole.error ?? remove.error} />
            </div>
          )}
          {members.data && (
            <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
              {members.data.map((m) => (
                <div key={m.user.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
                  <Link to={`/g/${group.id}/m/${m.user.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar user={m.user} size={40} />
                    <span className="min-w-0">
                      <span className="block font-semibold break-words">
                        {m.user.displayName} {m.user.id === me.id && <span className="font-normal text-muted">(tu)</span>}
                      </span>
                      <span className="block text-sm text-muted">
                        {m.role === "admin" ? "👑 Admin" : "Membro"} · <AuraNumber value={m.aura} colored className="text-sm" />
                      </span>
                    </span>
                  </Link>
                  {isAdmin && m.user.id !== me.id && (
                    <div className="flex shrink-0 flex-col items-end gap-1 min-[26rem]:flex-row">
                      <button
                        className="min-h-11 rounded-full px-3 text-[0.9375rem] font-semibold text-brand-ink active:bg-fill"
                        onClick={() => setRole.mutate({ userId: m.user.id, role: m.role === "admin" ? "member" : "admin" })}
                      >
                        {m.role === "admin" ? "Togli admin" : "Rendi admin"}
                      </button>
                      <button
                        className="min-h-11 rounded-full px-3 text-[0.9375rem] font-semibold text-bad-ink active:bg-bad-soft"
                        onClick={() => {
                          if (confirm(`Togliere ${m.user.displayName} dal gruppo? Perderà la sua aura qui.`)) remove.mutate(m.user.id);
                        }}
                      >
                        Rimuovi
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Section>

        <Button
          variant="danger"
          className="w-full"
          loading={remove.isPending && remove.variables === me.id}
          onClick={() => {
            if (confirm(`Uscire da "${group.name}"? Perderai la tua aura in questo gruppo.`)) remove.mutate(me.id, { onSuccess: () => navigate("/", { replace: true }) });
          }}
        >
          Esci dal gruppo
        </Button>
      </Page>
    </>
  );
}

function EditGroupSection() {
  const { group } = useGroupContext();
  const update = useUpdateGroup(group.id);
  const toast = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const parsed = groupSchema.safeParse({ name: fd.get("name"), description: fd.get("description"), emoji: fd.get("emoji") });
    if (!parsed.success) {
      const out: Record<string, string> = {};
      for (const i of parsed.error.issues) out[String(i.path[0])] ??= i.message;
      return setErrors(out);
    }
    setErrors({});
    update.mutate(parsed.data, { onSuccess: () => toast({ message: "Modifiche salvate" }) });
  }

  return (
    <Section title="Modifica gruppo">
      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl bg-card p-4" noValidate>
        <div className="grid grid-cols-[5.5rem_1fr] gap-3">
          <Field label="Emoji" name="emoji" defaultValue={group.emoji} maxLength={16} className="[&_input]:text-center [&_input]:text-[1.5rem]" error={errors.emoji} />
          <Field label="Nome" name="name" defaultValue={group.name} maxLength={LIMITS.groupNameMax} error={errors.name} />
        </div>
        <Field label="Descrizione" name="description" defaultValue={group.description} maxLength={LIMITS.groupDescriptionMax} error={errors.description} />
        {update.error && <ErrorBox error={update.error} />}
        <Button type="submit" variant="secondary" className="w-full" loading={update.isPending}>
          Salva modifiche
        </Button>
      </form>
    </Section>
  );
}
