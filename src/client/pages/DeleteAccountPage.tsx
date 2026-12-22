import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError } from "../../common/http";
import { useDeleteAccount } from "../api/auth";
import { Button, ErrorBox, Field, Page, Section, TopBar } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";

/** Cosa sparisce: lo stesso elenco nell'app (mobile/src/app/elimina-account.tsx) e nell'informativa privacy. */
export const DELETED_ITEMS = [
  "il profilo: nome, username, foto ed email",
  "i post che hai scritto e quelli su di te, con foto, video, commenti e reazioni",
  "l'aura che hai dato agli altri (la loro aura si ricalcola)",
  "amicizie, richieste, notifiche e i tuoi commenti e reazioni sui post degli altri",
];

/**
 * /profilo/elimina — elimina l'account (dalla 2.15.0; richiesta dell'utente, serve anche per l'App Store).
 * Si conferma con la password; la cancellazione è subito e non si torna indietro.
 */
export function DeleteAccountPage() {
  const me = useCurrentUser();
  const navigate = useNavigate();
  const del = useDeleteAccount();
  const [password, setPassword] = useState("");
  const fields = del.error instanceof ApiError ? del.error.fields : {};

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!password) return;
    del.mutate(password, {
      // ricarica tutto da capo: si riparte dalla landing, senza dati in memoria
      onSuccess: () => window.location.replace("/"),
      onError: () => setPassword(""),
    });
  }

  return (
    <>
      <TopBar title="Elimina account" back="/impostazioni" />
      <Page>
        <Section>
          <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-2xl bg-card p-4">
            <p className="text-base">
              Stai per eliminare l'account <span className="font-bold">@{me.username}</span>. Spariscono subito e per sempre:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-base text-muted">
              {DELETED_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="text-base font-semibold text-bad-ink">Non si può annullare.</p>
            <input type="text" name="username" autoComplete="username" value={me.username} readOnly hidden />
            <Field
              label="Password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (del.error) del.reset();
              }}
              hint="Per conferma, inserisci la password del tuo account."
              error={fields.password}
            />
            {del.error && !fields.password && <ErrorBox error={del.error} />}
            <Button type="submit" variant="danger" className="w-full" loading={del.isPending} disabled={!password}>
              Elimina per sempre
            </Button>
            <Button type="button" variant="secondary" className="w-full" onClick={() => navigate("/impostazioni")} disabled={del.isPending}>
              Annulla
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-muted">
            Come trattiamo i tuoi dati:{" "}
            <Link to="/privacy" className="font-semibold text-brand-ink">
              informativa privacy
            </Link>
          </p>
        </Section>
      </Page>
    </>
  );
}
