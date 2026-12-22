import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { loginSchema, registerSchema } from "../../shared/schemas";
import { useLogin, useRegister } from "../api/auth";
import { ApiError } from "../../common/http";
import { Wordmark } from "../components/Wordmark";
import { Button, ErrorBox, Field, cx, noAutofill } from "../components/ui";

export function fieldErrors(err: { issues: Array<{ path: PropertyKey[]; message: string }> }) {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[String(i.path[0])] ??= i.message;
  return out;
}

export function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="pt-safe mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="animate-rise-in mb-8 text-center">
        <img src="/icons/icon-192.png" alt="" className="mx-auto mb-4 size-20 rounded-[1.4rem]" />
        <h1>
          <Wordmark className="text-[2.5rem]" />
        </h1>
        <p className="mt-2 text-base text-muted">{subtitle}</p>
      </div>
      <h2 className="sr-only">{title}</h2>
      {children}
    </main>
  );
}

function useNextParam() {
  const [params] = useSearchParams();
  const next = params.get("next");
  return next ? `?next=${encodeURIComponent(next)}` : "";
}

export function LoginPage() {
  const login = useLogin();
  const nextQs = useNextParam();
  const [errors, setErrors] = useState<Record<string, string>>({});

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = loginSchema.safeParse(data);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    login.mutate(parsed.data);
  }

  return (
    <AuthFrame title="Accedi" subtitle="Chi ha più aura tra i tuoi amici?">
      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl bg-card p-4" noValidate>
        <Field label="Username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" error={errors.username} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" error={errors.password} />
        {login.error && <ErrorBox error={login.error} />}
        <Button type="submit" className="w-full" loading={login.isPending}>
          Accedi
        </Button>
        <p className="text-center text-base">
          <Link to="/password-dimenticata" className="font-semibold text-brand-ink">
            Password dimenticata?
          </Link>
        </p>
      </form>
      <p className="mt-6 text-center text-base text-muted">
        Non hai un account?{" "}
        <Link to={`/registrati${nextQs}`} className="font-semibold text-brand-ink">
          Registrati
        </Link>
      </p>
    </AuthFrame>
  );
}

export function RegisterPage() {
  const register = useRegister();
  const nextQs = useNextParam();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [accepted, setAccepted] = useState(false);
  const serverFields = register.error instanceof ApiError ? register.error.fields : {};

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { terms: _terms, ...data } = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = registerSchema.safeParse({ ...data, acceptTerms: true });
    const found = parsed.success ? {} : fieldErrors(parsed.error);
    // dalla 2.25.0 età e termini si confermano con una casella da spuntare (prima bastava la frase): il server ne salva la data
    if (!accepted) found.terms = "Per creare l'account spunta la casella.";
    if (!parsed.success || !accepted) return setErrors(found);
    setErrors({});
    register.mutate(parsed.data);
  }

  return (
    <AuthFrame title="Registrati" subtitle="Crea il tuo account e inizia a farmare aura.">
      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl bg-card p-4" noValidate>
        <Field
          label="Username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          hint="Lettere, numeri, punto e underscore."
          error={errors.username ?? serverFields.username}
        />
        <Field label="Nome visualizzato" name="displayName" autoComplete="nickname" error={errors.displayName ?? serverFields.displayName} />
        <Field label="Password" name="password" type="password" autoComplete="new-password" hint="Almeno 8 caratteri." error={errors.password ?? serverFields.password} />
        <Field
          label="Email (facoltativa)"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          hint="Serve solo per rientrare se dimentichi la password."
          error={errors.email ?? serverFields.email}
        />
        <div>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              name="terms"
              checked={accepted}
              onChange={(e) => {
                setAccepted(e.target.checked);
                if (e.target.checked) setErrors(({ terms: _t, ...rest }) => rest);
              }}
              aria-invalid={errors.terms ? true : undefined}
              aria-describedby={errors.terms ? "terms-error" : undefined}
              className={cx("mt-0.5 size-6 shrink-0 cursor-pointer accent-brand", errors.terms && "outline-2 outline-offset-2 outline-bad")}
              {...noAutofill}
            />
            <span className="text-sm text-muted">
              Ho almeno 14 anni e accetto i{" "}
              <Link to="/termini" className="font-semibold text-brand-ink">
                Termini d'uso
              </Link>{" "}
              e l'
              <Link to="/privacy" className="font-semibold text-brand-ink">
                informativa privacy
              </Link>
              .
            </span>
          </label>
          {errors.terms && (
            <p id="terms-error" className="mt-1.5 pl-9 text-sm text-bad-ink">
              {errors.terms}
            </p>
          )}
        </div>
        {register.error && !Object.keys(serverFields).length && <ErrorBox error={register.error} />}
        <Button type="submit" className="w-full" loading={register.isPending}>
          Crea account
        </Button>
      </form>
      <p className="mt-6 text-center text-base text-muted">
        Hai già un account?{" "}
        <Link to={`/login${nextQs}`} className="font-semibold text-brand-ink">
          Accedi
        </Link>
      </p>
    </AuthFrame>
  );
}
