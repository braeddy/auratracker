import { useState, type FormEvent } from "react";
import { displayNameSchema } from "../../shared/schemas";
import { useLogout, useUpdateMe } from "../api/auth";
import { useRemoveAvatar, useUploadAvatar } from "../api/uploads";
import { useCurrentUser } from "../lib/currentUser";
import { Avatar } from "../components/Avatar";
import { Link } from "react-router";
import { CameraIcon, SettingsIcon } from "../components/icons";
import { Button, Card, ErrorBox, Field, Spinner, TopBar } from "../components/ui";

export function ProfilePage() {
  const me = useCurrentUser();
  const update = useUpdateMe();
  const logout = useLogout();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const uploadAvatar = useUploadAvatar();
  const removeAvatar = useRemoveAvatar();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = displayNameSchema.safeParse(new FormData(e.currentTarget).get("displayName"));
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    update.mutate(parsed.data, { onSuccess: () => setSaved(true) });
  }

  return (
    <>
      <TopBar
        title="Profilo"
        right={
          <Link to="/impostazioni" aria-label="Impostazioni" className="grid size-10 place-items-center rounded-full text-ink-300 hover:bg-ink-800">
            <SettingsIcon className="size-5" />
          </Link>
        }
      />
      <main className="px-safe space-y-4 py-4">
        <Card className="flex flex-col items-center p-6 text-center">
          <label className="relative cursor-pointer rounded-full transition active:scale-95" aria-label="Cambia foto profilo">
            <Avatar user={me} size={88} />
            <span className="absolute -right-1 -bottom-1 grid size-8 place-items-center rounded-full bg-aura-500 text-white ring-4 ring-ink-900">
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
          <h2 className="mt-3 text-xl font-black">{me.displayName}</h2>
          <p className="text-sm text-ink-400">@{me.username}</p>
          {me.avatarUrl && (
            <button className="mt-2 text-xs font-bold text-ink-400 hover:text-minus" disabled={removeAvatar.isPending} onClick={() => removeAvatar.mutate()}>
              Rimuovi foto
            </button>
          )}
          {(uploadAvatar.error || removeAvatar.error) && (
            <div className="mt-3 w-full">
              <ErrorBox error={uploadAvatar.error ?? removeAvatar.error} />
            </div>
          )}
        </Card>

        <Card className="p-5">
          <form onSubmit={onSubmit} className="space-y-3" noValidate>
            <Field label="Nome visualizzato" name="displayName" defaultValue={me.displayName} error={error} onChange={() => setSaved(false)} />
            {update.error && <ErrorBox error={update.error} />}
            <Button type="submit" variant="secondary" className="w-full" loading={update.isPending}>
              {saved ? "Salvato ✓" : "Salva"}
            </Button>
          </form>
        </Card>

        <Card className="divide-y divide-white/5">
          {[
            { to: "/impostazioni?tab=generali", icon: "⚙️", label: "Impostazioni generali" },
            { to: "/impostazioni?tab=notifiche", icon: "🔔", label: "Notifiche push" },
            { to: "/impostazioni?tab=info", icon: "ℹ️", label: `Versione e novità · ${__APP_VERSION__}` },
          ].map((r) => (
            <Link key={r.to} to={r.to} className="flex items-center gap-3 px-4 py-3.5 font-semibold active:bg-ink-800">
              <span className="text-lg">{r.icon}</span>
              <span className="flex-1">{r.label}</span>
              <span className="text-ink-400">›</span>
            </Link>
          ))}
        </Card>

        <Button variant="danger" className="w-full" loading={logout.isPending} onClick={() => logout.mutate()}>
          Esci
        </Button>
      </main>
    </>
  );
}
