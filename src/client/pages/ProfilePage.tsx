import { useState, type FormEvent } from "react";
import { bioSchema, displayNameSchema, LIMITS } from "../../shared/schemas";
import { useUserProfile } from "../../common/stats";
import { useUpdateMe } from "../api/auth";
import { useRemoveAvatar, useUploadAvatar } from "../api/uploads";
import { Avatar } from "../components/Avatar";
import { CameraIcon } from "../components/icons";
import { Button, ErrorBox, Field, Page, RowLink, RowList, Section, Spinner, TextArea, TopBar } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { useToast } from "../lib/toast";
import { UserName } from "../components/Badges";

/** /profilo/modifica — solo foto, nome, descrizione e username (dalla 2.31.0); il resto sta in /impostazioni. */
export function ProfileSettingsPage() {
  const me = useCurrentUser();
  const update = useUpdateMe();
  const toast = useToast();
  const [error, setError] = useState<string>();
  const [bioError, setBioError] = useState<string>();
  // la descrizione sta nel profilo (dalla 2.31.0): finché non arriva il campo resta in attesa
  const profile = useUserProfile(me.id);
  const [bio, setBio] = useState<string>();
  const bioValue = bio ?? profile.data?.bio ?? "";
  const uploadAvatar = useUploadAvatar();
  const removeAvatar = useRemoveAvatar();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = displayNameSchema.safeParse(new FormData(e.currentTarget).get("displayName"));
    const parsedBio = bioSchema.safeParse(bioValue);
    setError(parsed.success ? undefined : parsed.error.issues[0]?.message);
    setBioError(parsedBio.success ? undefined : parsedBio.error.issues[0]?.message);
    if (!parsed.success || !parsedBio.success) return;
    update.mutate(
      { displayName: parsed.data, bio: parsedBio.data },
      {
        onSuccess: () => {
          setBio(parsedBio.data);
          void profile.refetch();
          toast({ message: "Profilo salvato" });
        },
      },
    );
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

        <Section title="Il tuo profilo">
          <form onSubmit={onSubmit} autoComplete="off" className="space-y-4 rounded-2xl bg-card p-4" noValidate>
            <Field label="Nome visualizzato" name="displayName" defaultValue={me.displayName} hint="È il nome che vedono gli amici." error={error} />
            <TextArea
              label="Descrizione"
              name="bio"
              value={bioValue}
              disabled={profile.isPending}
              onChange={(e) => {
                setBio(e.target.value);
                if (bioError) setBioError(undefined);
              }}
              placeholder="Qualcosa su di te: la vedono tutti nel tuo profilo."
              counter={`${bioValue.trim().length}/${LIMITS.bioMax}`}
              maxLength={LIMITS.bioMax + 20}
              rows={3}
              error={bioError}
            />
            {update.error && <ErrorBox error={update.error} />}
            <Button type="submit" variant="secondary" className="w-full" loading={update.isPending}>
              Salva
            </Button>
          </form>
        </Section>

        <Section title="Account">
          <RowList>
            <RowLink to="/profilo/username" icon="🪪" title="Username" value={`@${me.username}`} />
          </RowList>
          <p className="mt-2 px-1 text-sm text-muted">Preferenze, notifiche, aiuto e uscita stanno nelle Impostazioni (l'ingranaggio nel profilo).</p>
        </Section>
      </Page>
    </>
  );
}
