import type { UserPublic } from "../../shared/types";
import { cx } from "./ui";

// Persone: 6 colori a rotazione, sempre insieme all'iniziale e al nome.
const COLORS = ["#6250d6", "#2a78d6", "#0f8a6a", "#c2410c", "#b0367a", "#55606e"];

function colorFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

/** size in px al 100% del testo: si scala con la «Grandezza del testo» (rem). */
export function Avatar({ user, size = 40, className }: { user: Pick<UserPublic, "id" | "displayName" | "avatarUrl">; size?: number; className?: string }) {
  const initials = user.displayName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const rem = size / 16;
  return (
    <span
      className={cx("relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full align-middle font-bold text-white", className)}
      style={{ width: `${rem}rem`, height: `${rem}rem`, fontSize: `${rem * 0.4}rem`, background: colorFor(user.id) }}
      aria-hidden
    >
      {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="block size-full object-cover" loading="lazy" /> : initials}
    </span>
  );
}
