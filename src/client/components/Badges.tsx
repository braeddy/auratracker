import type { UserPublic } from "../../shared/types";
import { cx } from "./ui";

/**
 * Badge degli account (dalla 2.29.0). Li dà un admin dalla dashboard (scheda Utenti).
 * - «Verificato»: spunta viola accanto al nome, ovunque compaia (post, commenti, classifica, amici, profilo…).
 * - «Team» (admin): solo nel profilo, vedi UserProfilePage.
 */

const SEAL =
  "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z";

/** Spunta su sigillo: viola col segno bianco; su fondo scuro (`onDark`) bianca col segno viola. Alta come il testo. */
export function VerifiedBadge({ onDark = false, className }: { onDark?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      aria-label="Verificato"
      className={cx("inline-block size-[1.05em] shrink-0 align-[-0.15em]", onDark ? "text-white" : "text-brand", className)}
    >
      <title>Verificato</title>
      <path d={SEAL} fill="currentColor" />
      <path d="m8.6 12.2 2.3 2.3 4.5-4.6" fill="none" stroke={onDark ? "var(--color-brand)" : "#fff"} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Il nome visualizzato con la spunta se l'account è verificato. La spunta resta attaccata all'ultima parola. */
export function UserName({ user, onDark }: { user: Pick<UserPublic, "displayName" | "verified">; onDark?: boolean }) {
  if (!user.verified) return <>{user.displayName}</>;
  const i = user.displayName.lastIndexOf(" ");
  const head = i >= 0 ? user.displayName.slice(0, i + 1) : "";
  const last = i >= 0 ? user.displayName.slice(i + 1) : user.displayName;
  return (
    <>
      {head}
      <span className="whitespace-nowrap">
        {last}
        {" "}
        <VerifiedBadge onDark={onDark} />
      </span>
    </>
  );
}
