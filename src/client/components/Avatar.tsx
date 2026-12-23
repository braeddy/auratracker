import { tierInfo, type SeasonTier } from "../../shared/seasons";
import type { UserPublic } from "../../shared/types";
import { cx } from "./ui";

// Persone: 6 colori a rotazione, sempre insieme all'iniziale e al nome.
const COLORS = ["#6250d6", "#2a78d6", "#0f8a6a", "#c2410c", "#b0367a", "#55606e"];

export function colorFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length]!;
}

export const initialsOf = (displayName: string) =>
  displayName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/**
 * Cornice della fascia dell'ultima stagione (dalla 2.27.0): un anello del colore della fascia, il diamante anche con
 * un alone. Prende il posto dell'anello di `className` (lo stile in linea vince sulla classe).
 */
function frameShadow(tier: SeasonTier, size: number) {
  const { color } = tierInfo(tier);
  const w = Math.max(2, Math.round(size * 0.055)) / 16;
  return `0 0 0 ${w}rem ${color}${tier === "diamond" ? `, 0 0 ${w * 4}rem ${color}` : ""}`;
}

/** size in px al 100% del testo: si scala con la «Grandezza del testo» (rem). */
export function Avatar({
  user,
  size = 40,
  className,
  frame,
}: {
  user: Pick<UserPublic, "id" | "displayName" | "avatarUrl">;
  size?: number;
  className?: string;
  frame?: SeasonTier | null;
}) {
  const initials = initialsOf(user.displayName);
  const rem = size / 16;
  return (
    <span
      className={cx("relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full align-middle font-bold text-white", className)}
      style={{
        width: `${rem}rem`,
        height: `${rem}rem`,
        fontSize: `${rem * 0.4}rem`,
        background: colorFor(user.id),
        ...(frame ? { boxShadow: frameShadow(frame, size) } : {}),
      }}
      aria-hidden
    >
      {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="block size-full object-cover" loading="lazy" /> : initials}
    </span>
  );
}
