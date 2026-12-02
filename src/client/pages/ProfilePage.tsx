import { useState, type FormEvent } from "react";
import { displayNameSchema } from "../../shared/schemas";
import { useLogout, useUpdateMe } from "../api/auth";
import { useCurrentUser } from "../lib/currentUser";
import { Avatar } from "../components/Avatar";
import { Button, Card, ErrorBox, Field, TopBar } from "../components/ui";

export function ProfilePage() {
  const me = useCurrentUser();
  const update = useUpdateMe();
  const logout = useLogout();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = displayNameSchema.safeParse(new FormData(e.currentTarget).get("displayName"));
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    update.mutate(parsed.data, { onSuccess: () => setSaved(true) });
  }

  return (
    <>
      <TopBar title="Profilo" />
      <main className="px-safe space-y-4 py-4">
        <Card className="flex flex-col items-center p-6 text-center">
          <Avatar user={me} size={88} />
          <h2 className="mt-3 text-xl font-black">{me.displayName}</h2>
          <p className="text-sm text-ink-400">@{me.username}</p>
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

        <Button variant="danger" className="w-full" loading={logout.isPending} onClick={() => logout.mutate()}>
          Esci
        </Button>
      </main>
    </>
  );
}
