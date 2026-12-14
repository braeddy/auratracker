import type { UserPublic } from "@shared/types";
import { useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { usePrefs } from "@/lib/prefs";
import { brand } from "@/theme/colors";

/**
 * Badge degli account (dalla 0.25.0, con la webapp 2.29.0; copia di src/client/components/Badges.tsx). Li dà un admin
 * dalla dashboard (scheda Utenti).
 * - «Verificato»: spunta viola accanto al nome, ovunque compaia (post, commenti, classifica, amici, profilo…).
 * - «Team» (admin): solo nel profilo, vedi profile-view.tsx.
 */

const SEAL =
  "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z";

/**
 * Spunta su sigillo: viola col segno bianco; su fondo scuro (`onDark`) bianca col segno viola. `size` ≈ il corpo del testo.
 * `nudge` = quanto abbassarla (punti): di norma il 18% del corpo; i testi con un'interlinea fissa e stretta (il nome nel
 * profilo) la mettono già più in basso, e lì va 0.
 * Misure e spostamento seguono il testo vicino: la grandezza del testo di iOS (`fontScale`, Dynamic Type) e quella
 * delle impostazioni dell'app (dalla 0.25.1: prima la spunta restava piccola e scendeva sotto le lettere).
 */
export function VerifiedBadge({ onDark = false, size = 16, nudge }: { onDark?: boolean; size?: number; nudge?: number }) {
  const k = useWindowDimensions().fontScale * (usePrefs().textSize / 100);
  const s = Math.round(size * 1.05 * k);
  const dy = (nudge ?? size * 0.18) * k;
  return (
    // dentro un <Txt> la vista è in linea col testo: la si abbassa un poco per centrarla sulle lettere
    <View accessible accessibilityRole="image" accessibilityLabel="Verificato" style={{ width: s, height: s, transform: [{ translateY: Math.round(dy) }] }}>
      <Svg width={s} height={s} viewBox="0 0 24 24">
        <Path d={SEAL} fill={onDark ? "#fff" : brand.hex} />
        <Path d="m8.6 12.2 2.3 2.3 4.5-4.6" fill="none" stroke={onDark ? brand.hex : "#fff"} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

/** Il nome visualizzato con la spunta se l'account è verificato: va messo dentro un <Txt>. */
export function UserName({
  user,
  onDark,
  size,
  nudge,
}: {
  user: Pick<UserPublic, "displayName" | "verified">;
  onDark?: boolean;
  size?: number;
  nudge?: number;
}) {
  if (!user.verified) return <>{user.displayName}</>;
  return (
    <>
      {user.displayName}
      {" "}
      <VerifiedBadge onDark={onDark} size={size} nudge={nudge} />
    </>
  );
}
