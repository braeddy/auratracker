import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { changePasswordSchema, forgotPasswordSchema, resetPasswordSchema, setEmailSchema } from "../../shared/schemas";
import {
  useAccountEmail,
  useChangePassword,
  useConfirmEmail,
  useForgotPassword,
  useRemoveEmail,
  useResetPassword,
  useSetEmail,
} from "../../common/account";
import { ApiError } from "../../common/http";
import { Button, ErrorBox, Field, Page, Section, Spinner, TopBar } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { useToast } from "../lib/toast";
import { AuthFrame, fieldErrors } from "./AuthPages";

/** Password ed email dell'account (dalla 2.35.0): recupero dal link, cambio password, email facoltativa. */

const cardClass = "space-y-4 rounded-2xl bg-card p-4";
const errorsOf = (err: unknown): Record<string, string | undefined> => (err instanceof ApiError ? err.fields : {});
/** Il token sta dopo «#»: non arriva ai server insieme all'indirizzo. */
const useLinkToken = () => useState(() => window.location.hash.slice(1))[0];

function BackToLogin() {
  return (
    <p className="mt-6 text-center text-base">
      <Link to="/login" className="font-semibold text-brand-ink">
        Torna all'accesso
      </Link>
    </p>
  );
}

/** /password-dimenticata */
export function ForgotPasswordPage() {
  const forgot = useForgotPassword();
  const [error, setError] = useState<string>();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) return setError(fieldErrors(parsed.error).identifier);
    setError(undefined);
    forgot.mutate(parsed.data.identifier);
  }

  return (
    <AuthFrame title="Password dimenticata" subtitle="Password dimenticata? Ti mandiamo un link.">
      {forgot.isSuccess ? (
        <div className={cardClass} role="status">
          <p className="text-lg font-bold">📬 Controlla la tua email</p>
          <p className="text-base text-muted">
            Se l'account esiste e ha un'email confermata, il link arriva tra poco. Vale un'ora: guarda anche nello spam.
          </p>
          <p className="text-base text-muted">
            Non avevi aggiunto un'email?{" "}
            <Link to="/supporto" className="font-semibold text-brand-ink">
              Scrivi al supporto
            </Link>
            .
          </p>
        </div>
      ) : (
        <form onSubmit={onSubmit} className={cardClass} noValidate>
          <Field label="Username o email" name="identifier" autoComplete="username" autoCapitalize="none" autoCorrect="off" error={error} />
          {forgot.error && <ErrorBox error={forgot.error} />}
          <Button type="submit" className="w-full" loading={forgot.isPending}>
            Mandami il link
          </Button>
        </form>
      )}
      <BackToLogin />
    </AuthFrame>
  );
}

/** /reimposta-password#<token>, dal link dell'email */
export function ResetPasswordPage() {
  const token = useLinkToken();
  const reset = useResetPassword();
  const [errors, setErrors] = useState<Record<string, string>>({});

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = resetPasswordSchema.safeParse({ token, ...Object.fromEntries(new FormData(e.currentTarget)) });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    reset.mutate(parsed.data);
  }

  return (
    <AuthFrame title="Nuova password" subtitle="Scegli la tua nuova password.">
      {reset.isSuccess ? (
        <div className={cardClass} role="status">
          <p className="text-lg font-bold">✅ Password cambiata</p>
          <p className="text-base text-muted">Per sicurezza sei uscito da tutti i dispositivi: accedi con quella nuova, qui o nell'app.</p>
          {/* ricarica tutto: se qui c'era una sessione aperta, adesso non vale più */}
          <Button className="w-full" onClick={() => window.location.assign("/login")}>
            Accedi
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className={cardClass} noValidate>
          <Field label="Nuova password" name="password" type="password" autoComplete="new-password" hint="Almeno 8 caratteri." error={errors.password} />
          {(errors.token || reset.error) && (
            <>
              <ErrorBox error={reset.error ?? new Error(errors.token)} />
              <p className="text-base">
                <Link to="/password-dimenticata" className="font-semibold text-brand-ink">
                  Chiedi un nuovo link
                </Link>
              </p>
            </>
          )}
          <Button type="submit" className="w-full" loading={reset.isPending}>
            Salva la password
          </Button>
        </form>
      )}
    </AuthFrame>
  );
}

/** /conferma-email#<token>: si conferma con un tocco, così non basta che un antivirus apra il link. */
export function ConfirmEmailPage() {
  const token = useLinkToken();
  const confirm = useConfirmEmail();
  return (
    <AuthFrame title="Conferma l'email" subtitle="Un tocco e l'email è collegata.">
      <div className={cardClass}>
        {confirm.isSuccess ? (
          <div role="status" className="space-y-1">
            <p className="text-lg font-bold">✅ Email confermata</p>
            <p className="text-base text-muted">Se dimentichi la password, il link per rientrare arriva qui. Puoi tornare nell'app.</p>
          </div>
        ) : (
          <>
            <p className="text-base text-muted">La useremo solo per farti rientrare se dimentichi la password.</p>
            {confirm.error && <ErrorBox error={confirm.error} />}
            <Button className="w-full" loading={confirm.isPending} onClick={() => confirm.mutate(token)}>
              Conferma l'email
            </Button>
          </>
        )}
      </div>
      <p className="mt-6 text-center text-base">
        <Link to="/" className="font-semibold text-brand-ink">
          Vai ad AuraTracker
        </Link>
      </p>
    </AuthFrame>
  );
}

/** /impostazioni/password */
export function ChangePasswordPage() {
  const me = useCurrentUser();
  const change = useChangePassword();
  const navigate = useNavigate();
  const toast = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const server = errorsOf(change.error);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = changePasswordSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    change.mutate(parsed.data, {
      onSuccess: () => {
        toast({ message: "Password cambiata" });
        navigate("/impostazioni", { replace: true });
      },
    });
  }

  return (
    <>
      <TopBar title="Cambia password" back="/impostazioni" />
      <Page>
        <Section>
          <form onSubmit={onSubmit} noValidate className={cardClass}>
            {/* per i gestori di password: così aggiornano quella salvata per questo username */}
            <input type="text" name="username" autoComplete="username" value={me.username} readOnly hidden />
            <Field
              label="Password di adesso"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              error={errors.currentPassword ?? server.currentPassword}
            />
            <Field
              label="Nuova password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              hint="Almeno 8 caratteri. Gli altri dispositivi usciranno dall'account."
              error={errors.newPassword ?? server.newPassword}
            />
            {change.error && !Object.keys(server).length && <ErrorBox error={change.error} />}
            <Button type="submit" className="w-full" loading={change.isPending}>
              Cambia password
            </Button>
          </form>
        </Section>
      </Page>
    </>
  );
}

/** /impostazioni/email */
export function AccountEmailPage() {
  const status = useAccountEmail();
  const save = useSetEmail();
  const remove = useRemoveEmail();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const failed = save.error ?? remove.error;
  const server = errorsOf(failed);
  const data = status.data;

  function done() {
    setEmail("");
    setPassword("");
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    remove.reset();
    const parsed = setEmailSchema.safeParse({ email, password });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    save.mutate(parsed.data, { onSuccess: done });
  }
  function onRemove() {
    save.reset();
    if (!password) return setErrors({ password: "Inserisci la password." });
    setErrors({});
    remove.mutate(password, { onSuccess: done });
  }

  return (
    <>
      <TopBar title="Email" back="/impostazioni" />
      <Page>
        {status.isPending ? (
          <Spinner className="mx-auto mt-8 size-6" />
        ) : !data ? (
          <ErrorBox error={status.error} />
        ) : (
          <Section>
            <form onSubmit={onSubmit} noValidate className={cardClass}>
              <p className="text-base text-muted">Serve solo per rientrare se dimentichi la password. Non la vede nessun altro utente.</p>
              {data.email && (
                <p className="text-base break-words">
                  ✅ <span className="font-semibold">{data.email}</span>
                </p>
              )}
              {data.pending && (
                <p className="text-base break-words" role="status">
                  📬 Apri il link che abbiamo mandato a <span className="font-semibold">{data.pending}</span>. Vale 24 ore: guarda anche nello spam.
                </p>
              )}
              {!data.available ? (
                <p className="text-base font-semibold">Le email non sono ancora attive. Riprova più avanti.</p>
              ) : (
                <Field
                  label={data.email ? "Nuova email" : "Email"}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={errors.email ?? server.email}
                />
              )}
              {(data.available || data.email) && (
                <Field
                  label="Password"
                  type="password"
                  autoComplete="current-password"
                  hint="Per confermare che sei tu."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  error={errors.password ?? server.password}
                />
              )}
              {failed && !Object.keys(server).length && <ErrorBox error={failed} />}
              {data.available && (
                <Button type="submit" className="w-full" loading={save.isPending} disabled={remove.isPending}>
                  Manda il link di conferma
                </Button>
              )}
              {data.email && (
                <Button type="button" variant="secondary" className="w-full" loading={remove.isPending} disabled={save.isPending} onClick={onRemove}>
                  Togli l'email
                </Button>
              )}
            </form>
          </Section>
        )}
      </Page>
    </>
  );
}
