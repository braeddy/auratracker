import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { groupSchema, LIMITS } from "../../shared/schemas";
import { useMembers, useRegenerateInvite, useRemoveMember, useSetRole, useUpdateGroup } from "../api/groups";
import { Avatar } from "../components/Avatar";
import { AuraNumber } from "../components/AuraNumber";
import { CopyIcon, ShareIcon } from "../components/icons";
import { Button, Card, ErrorBox, Field, Spinner, TopBar } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { copyText, shareOrCopy } from "../lib/share";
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
  const [toast, setToast] = useState<string>();

  const link = `${location.origin}/join/${group.inviteCode}`;
  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(undefined), 2000);
  };

  return (
    <>
      <TopBar title="Impostazioni" subtitle={`${group.emoji} ${group.name}`} back={`/g/${group.id}`} />
      <main className="px-safe space-y-4 py-4">
        {params.get("nuovo") && (
          <div className="animate-rise rounded-2xl bg-plus/10 p-4 text-sm text-plus ring-1 ring-plus/30">
            Gruppo creato! 🎉 Ora invita i tuoi amici con il codice o il link.
          </div>
        )}

        <Card className="p-5">
          <h2 className="text-sm font-bold text-ink-300">Codice invito</h2>
          <p className="my-3 text-center font-mono text-4xl font-black tracking-[0.3em] text-gold-400">{group.inviteCode}</p>
          <p className="truncate text-center text-xs text-ink-400">{link}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={async () => flash((await copyText(link)) ? "Link copiato" : "Copia non riuscita")}>
              <CopyIcon className="size-4" /> Copia link
            </Button>
            <Button
              onClick={async () => {
                const r = await shareOrCopy({ title: `Unisciti a ${group.name} su AuraTracker`, text: `Entra nel gruppo "${group.name}" con il codice ${group.inviteCode}`, url: link });
                if (r === "copied") flash("Link copiato");
              }}
            >
              <ShareIcon className="size-4" /> Condividi
            </Button>
          </div>
          {isAdmin && (
            <Button
              variant="ghost"
              className="mt-2 w-full text-sm"
              loading={regen.isPending}
              onClick={() => {
                if (confirm("Rigenerare il codice? Il codice e il link attuali smetteranno di funzionare.")) regen.mutate();
              }}
            >
              Rigenera codice
            </Button>
          )}
          {toast && <p className="mt-2 text-center text-sm font-bold text-plus" role="status">{toast}</p>}
        </Card>

        {isAdmin && <EditGroupCard />}

        <Card className="p-5">
          <h2 className="mb-3 text-sm font-bold text-ink-300">Membri {members.data && `(${members.data.length})`}</h2>
          {members.isPending && <Spinner className="text-aura-400" />}
          {members.isError && <ErrorBox error={members.error} />}
          {(setRole.error || remove.error) && <ErrorBox error={setRole.error ?? remove.error} />}
          <ul className="divide-y divide-white/5">
            {members.data?.map((m) => (
              <li key={m.user.id} className="flex items-center gap-3 py-3">
                <Link to={`/g/${group.id}/m/${m.user.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar user={m.user} />
                  <div className="min-w-0">
                    <p className="truncate font-bold">
                      {m.user.displayName} {m.user.id === me.id && <span className="text-ink-400">(tu)</span>}
                    </p>
                    <p className="text-xs text-ink-400">
                      {m.role === "admin" ? "👑 admin" : "membro"} · <AuraNumber value={m.aura} colored className="text-xs" />
                    </p>
                  </div>
                </Link>
                {isAdmin && m.user.id !== me.id && (
                  <div className="flex shrink-0 gap-1">
                    <button
                      className="rounded-xl px-2.5 py-1.5 text-xs font-bold text-aura-300 ring-1 ring-ink-700"
                      onClick={() => setRole.mutate({ userId: m.user.id, role: m.role === "admin" ? "member" : "admin" })}
                    >
                      {m.role === "admin" ? "Togli admin" : "Rendi admin"}
                    </button>
                    <button
                      className="rounded-xl px-2.5 py-1.5 text-xs font-bold text-minus ring-1 ring-minus/30"
                      onClick={() => {
                        if (confirm(`Rimuovere ${m.user.displayName} dal gruppo?`)) remove.mutate(m.user.id);
                      }}
                    >
                      Rimuovi
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>

        <Button
          variant="danger"
          className="w-full"
          loading={remove.isPending && remove.variables === me.id}
          onClick={() => {
            if (confirm(`Vuoi davvero uscire da "${group.name}"? Perderai la tua aura in questo gruppo.`))
              remove.mutate(me.id, { onSuccess: () => navigate("/", { replace: true }) });
          }}
        >
          Esci dal gruppo
        </Button>
      </main>
    </>
  );
}

function EditGroupCard() {
  const { group } = useGroupContext();
  const update = useUpdateGroup(group.id);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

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
    update.mutate(parsed.data, { onSuccess: () => setSaved(true) });
  }

  return (
    <Card className="p-5">
      <h2 className="mb-3 text-sm font-bold text-ink-300">Modifica gruppo</h2>
      <form onSubmit={onSubmit} onChange={() => setSaved(false)} className="space-y-3" noValidate>
        <div className="grid grid-cols-[5rem_1fr] gap-3">
          <Field label="Emoji" name="emoji" defaultValue={group.emoji} maxLength={16} className="[&_input]:text-center [&_input]:text-2xl" error={errors.emoji} />
          <Field label="Nome" name="name" defaultValue={group.name} maxLength={LIMITS.groupNameMax} error={errors.name} />
        </div>
        <Field label="Descrizione" name="description" defaultValue={group.description} maxLength={LIMITS.groupDescriptionMax} error={errors.description} />
        {update.error && <ErrorBox error={update.error} />}
        <Button type="submit" variant="secondary" className="w-full" loading={update.isPending}>
          {saved ? "Salvato ✓" : "Salva modifiche"}
        </Button>
      </form>
    </Card>
  );
}
