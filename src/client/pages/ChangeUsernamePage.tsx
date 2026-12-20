import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { usernameSchema } from "../../shared/schemas";
import { ApiError } from "../../common/http";
import { useChangeUsername } from "../api/auth";
import { useUsernameAvailable } from "../../common/account";
import { CheckIcon } from "../components/icons";
import { Button, ErrorBox, Field, Page, Section, Spinner, TopBar, cx } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { useToast } from "../lib/toast";

/** Quanto aspettare dopo l'ultima lettera prima di chiedere al server se lo username è libero. */
const CHECK_DELAY_MS = 400;

/**
 * /profilo/username — cambio username (dalla 2.11.0; richiesta dell'utente: «prima di cambiarlo il sistema deve
 * controllare che non sia già occupato e deve chiedere una conferma anche con la password dell'account»).
 * Due passi: si scrive il nuovo username (il server dice mentre si scrive se è libero), poi si conferma con la password.
 */
export function ChangeUsernamePage() {
  const me = useCurrentUser();
  const navigate = useNavigate();
  const toast = useToast();
  const change = useChangeUsername();

  const [value, setValue] = useState("");
  const [checked, setChecked] = useState(""); // il valore dopo la pausa: è quello che si controlla sul server
  const [step, setStep] = useState<"username" | "password">("username");
  const [password, setPassword] = useState("");

  const trimmed = value.trim().replace(/^@/, "");
  useEffect(() => {
    const t = setTimeout(() => setChecked(trimmed), CHECK_DELAY_MS);
    return () => clearTimeout(t);
  }, [trimmed]);

  // prima il formato, qui nel browser (stessi controlli del server), poi la disponibilità
  const format = trimmed ? usernameSchema.safeParse(trimmed) : null;
  const formatError = format && !format.success ? format.error.issues[0]?.message : undefined;
  const availability = useUsernameAvailable(format?.success ? checked : "");
  const settled = checked === trimmed && !availability.isFetching;
  const available = !!format?.success && settled && availability.data?.available === true;
  const serverError = settled && availability.data && !availability.data.available ? availability.data.error : undefined;

  const fields = change.error instanceof ApiError ? change.error.fields : {};

  function next(e: FormEvent) {
    e.preventDefault();
    if (!available) return;
    change.reset();
    setStep("password");
  }

  function confirm(e: FormEvent) {
    e.preventDefault();
    if (!password) return;
    change.mutate(
      { username: trimmed, password },
      {
        onSuccess: ({ user }) => {
          toast({ message: `Ora sei @${user.username}` });
          navigate("/profilo/modifica", { replace: true });
        },
        onError: (err) => {
          // username preso nel frattempo da qualcun altro: si torna a sceglierne un altro
          if (err instanceof ApiError && err.fields.username) setStep("username");
          setPassword("");
        },
      },
    );
  }

  return (
    <>
      <TopBar title="Cambia username" back="/profilo/modifica" />
      <Page>
        {step === "username" ? (
          <Section>
            <form onSubmit={next} autoComplete="off" noValidate className="space-y-4 rounded-2xl bg-card p-4">
              <p className="text-base text-muted">
                Adesso sei <span className="font-semibold text-ink">@{me.username}</span>. Con quello nuovo ti cercano gli amici e
                accedi all'app; amici, post e aura restano tutti.
              </p>
              <Field
                label="Nuovo username"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  if (change.error) change.reset();
                }}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                maxLength={30}
                placeholder="es. marco.rossi"
                error={formatError ?? serverError ?? fields.username}
              />
              {/* lo stato del controllo, sotto il campo (l'errore lo mostra già il campo) */}
              {format?.success && !serverError && !fields.username && (
                <p className={cx("-mt-2 flex items-center gap-1.5 text-sm font-semibold", available ? "text-up-ink" : "text-muted")} aria-live="polite">
                  {available ? (
                    <>
                      <CheckIcon className="size-4" strokeWidth={3} /> @{trimmed} è libero
                    </>
                  ) : (
                    <>
                      <Spinner className="size-4" /> Controllo se è libero…
                    </>
                  )}
                </p>
              )}
              {availability.isError && <ErrorBox error={availability.error} />}
              <Button type="submit" className="w-full" disabled={!available}>
                Continua
              </Button>
            </form>
          </Section>
        ) : (
          <Section>
            <form onSubmit={confirm} noValidate className="space-y-4 rounded-2xl bg-card p-4">
              <p className="text-base">
                Il tuo username diventerà <span className="font-bold">@{trimmed}</span>. Per confermare, inserisci la password del tuo account.
              </p>
              {/* per i gestori di password: così aggiornano lo username salvato con quello nuovo */}
              <input type="text" name="username" autoComplete="username" value={trimmed} readOnly hidden />
              <Field
                label="Password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                error={fields.password}
              />
              {change.error && !fields.password && !fields.username && <ErrorBox error={change.error} />}
              <Button type="submit" className="w-full" loading={change.isPending} disabled={!password}>
                Cambia username
              </Button>
              <Button type="button" variant="secondary" className="w-full" onClick={() => setStep("username")} disabled={change.isPending}>
                Indietro
              </Button>
            </form>
          </Section>
        )}
      </Page>
    </>
  );
}
