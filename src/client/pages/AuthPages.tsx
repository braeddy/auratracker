import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { loginSchema, registerSchema } from "../../shared/schemas";
import { useLogin, useRegister } from "../api/auth";
import { ApiError } from "../api/client";
import { Button, ErrorBox, Field } from "../components/ui";

function fieldErrors(err: { issues: Array<{ path: PropertyKey[]; message: string }> }) {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[String(i.path[0])] ??= i.message;
  return out;
}

function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="pt-safe px-safe mx-auto flex min-h-dvh max-w-sm flex-col justify-center py-10">
      <div className="animate-rise mb-8 text-center">
        <div className="mx-auto mb-4 grid size-20 place-items-center rounded-[28px] bg-gradient-to-br from-aura-500 to-aura-600 text-4xl shadow-2xl shadow-aura-500/40">
          ✨
        </div>
        <h1 className="text-3xl font-black tracking-tight">
          Aura<span className="text-gold-400">Tracker</span>
        </h1>
        <p className="mt-1 text-ink-300">{subtitle}</p>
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
    <AuthFrame title="Accedi" subtitle="Chi ha più aura nel gruppo?">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" error={errors.username} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" error={errors.password} />
        {login.error && <ErrorBox error={login.error} />}
        <Button type="submit" className="w-full" loading={login.isPending}>
          Accedi
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-300">
        Non hai un account?{" "}
        <Link to={`/registrati${nextQs}`} className="font-bold text-aura-400">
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
  const serverFields = register.error instanceof ApiError ? register.error.fields : {};

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = registerSchema.safeParse(data);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    register.mutate(parsed.data);
  }

  return (
    <AuthFrame title="Registrati" subtitle="Crea il tuo account e inizia a farmare aura.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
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
        {register.error && !Object.keys(serverFields).length && <ErrorBox error={register.error} />}
        <Button type="submit" className="w-full" loading={register.isPending}>
          Crea account
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-300">
        Hai già un account?{" "}
        <Link to={`/login${nextQs}`} className="font-bold text-aura-400">
          Accedi
        </Link>
      </p>
    </AuthFrame>
  );
}
