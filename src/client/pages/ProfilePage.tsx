import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { displayNameSchema } from "../../shared/schemas";
import { useIsAdmin } from "../api/admin";
import { useLogout, useUpdateMe } from "../api/auth";
import { useRemoveAvatar, useUploadAvatar } from "../api/uploads";
import { Avatar } from "../components/Avatar";
import { openTutorial } from "../lib/tutorial";
import { CameraIcon } from "../components/icons";
import { Button, ErrorBox, Field, Page, RowButton, RowLink, RowList, Section, Spinner, TopBar } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { useToast } from "../lib/toast";
import { UserName } from "../components/Badges";

/** /profilo/modifica — foto, nome, impostazioni dell'app e uscita. Il profilo vero e proprio sta su /profilo. */
export function ProfileSettingsPage() {
  const me = useCurrentUser();
  const update = useUpdateMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const toast = useToast();
  const [error, setError] = useState<string>();
  const uploadAvatar = useUploadAvatar();
  const removeAvatar = useRemoveAvatar();
  // Solo gli admin vedono la voce; per gli altri la richiesta risponde 404 e non compare nulla.
  const isAdmin = useIsAdmin();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = displayNameSchema.safeParse(new FormData(e.currentTarget).get("displayName"));
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    update.mutate(parsed.data, { onSuccess: () => toast({ message: "Nome salvato" }) });
  }

  return (
    <>
      <TopBar title="Modifica profilo" back="/profilo" />
      <Page>
        {/* La tua scheda */}
        <section className="mb-6 flex items-center gap-4 rounded-2xl bg-card p-4">
          <label className="relative shrink-0 cursor-pointer rounded-full transition-transform duration-300 ease-spring active:scale-95" aria-label="Cambia foto profilo">
            <Avatar user={me} size={72} />
            <span className="glass-tint absolute -right-1 -bottom-1 grid size-8 place-items-center rounded-full">
              {uploadAvatar.isPending ? <Spinner className="size-4" /> : <CameraIcon className="size-4" />}
            </span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={uploadAvatar.isPending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) uploadAvatar.mutate(file);
              }}
            />
          </label>
          <div className="min-w-0 flex-1">
            <p className="text-[1.25rem] leading-tight font-bold break-words"><UserName user={me} /></p>
            <p className="text-base text-muted">@{me.username}</p>
            {me.avatarUrl && (
              <button className="mt-1 min-h-11 text-[0.9375rem] font-semibold text-brand-ink disabled:opacity-50" disabled={removeAvatar.isPending} onClick={() => removeAvatar.mutate()}>
                Rimuovi foto
              </button>
            )}
          </div>
        </section>
        {(uploadAvatar.error || removeAvatar.error) && (
          <div className="-mt-3 mb-6">
            <ErrorBox error={uploadAvatar.error ?? removeAvatar.error} />
          </div>
        )}

        <Section title="Il tuo nome">
          <form onSubmit={onSubmit} autoComplete="off" className="space-y-4 rounded-2xl bg-card p-4" noValidate>
            <Field label="Nome visualizzato" name="displayName" defaultValue={me.displayName} hint="È il nome che vedono gli amici." error={error} />
            {update.error && <ErrorBox error={update.error} />}
            <Button type="submit" variant="secondary" className="w-full" loading={update.isPending}>
              Salva
            </Button>
          </form>
        </Section>

        <Section title="App">
          <RowList>
            <RowLink to="/impostazioni?tab=generali" icon="🎨" title="Aspetto e preferenze" detail="Tema, grandezza del testo, effetto vetro" />
            <RowLink to="/impostazioni?tab=notifiche" icon="🔔" title="Notifiche" />
            <RowButton onClick={openTutorial} icon="🧭" title="Come funziona" detail="Rivedi il tutorial" />
            {isAdmin && <RowLink to="/admin" icon="🛠️" title="Dashboard admin" detail="Statistiche, salute e bacheca del team" />}
            {/* in fondo, subito prima di «Esci» (dalla 2.10.5); «Condividi il link dell'app» sta solo in Amici */}
            <RowLink to="/impostazioni?tab=info" icon="ℹ️" title="Versione e novità" value={__APP_VERSION__} />
            <RowLink to="/termini" icon="📜" title="Termini d'uso" detail="Le regole, segnalare e bloccare" />
            <RowLink to="/privacy" icon="🔒" title="Privacy" detail="Quali dati usiamo e perché" />
            <RowLink to="/supporto" icon="🛟" title="Supporto" detail="Aiuto e contatti" />
          </RowList>
        </Section>

        <Section title="Account">
          <RowList>
            <RowLink to="/profilo/username" icon="🪪" title="Username" value={`@${me.username}`} />
            <RowLink to="/profilo/archiviati" icon="🗂️" title="Post archiviati" detail="Li vedi solo tu" />
            <RowLink to="/profilo/bloccati" icon="🚫" title="Persone bloccate" />
            <RowButton onClick={() => logout.mutate()} disabled={logout.isPending} danger icon="🚪" title={logout.isPending ? "Uscita…" : "Esci"} />
            <RowButton onClick={() => navigate("/profilo/elimina")} danger icon="🗑️" title="Elimina account" />
          </RowList>
        </Section>
      </Page>
    </>
  );
}
