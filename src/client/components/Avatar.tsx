import type { UserPublic } from "../../shared/types";
import { cx } from "./ui";

const COLORS = ["bg-aura-600", "bg-pink-600", "bg-sky-600", "bg-emerald-600", "bg-amber-600", "bg-rose-600", "bg-indigo-600", "bg-teal-600"];

function colorFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function Avatar({ user, size = 40, className }: { user: Pick<UserPublic, "id" | "displayName" | "avatarUrl">; size?: number; className?: string }) {
  const initials = user.displayName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className={cx("relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-black text-white", colorFor(user.id), className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden
    >
      {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="size-full object-cover" loading="lazy" /> : initials}
    </span>
  );
}
