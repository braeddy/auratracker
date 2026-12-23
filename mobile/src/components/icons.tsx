import type { ReactNode } from "react";
import type { ColorValue } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

/**
 * Le icone della webapp (src/client/components/icons.tsx), stessi tracciati in stile lucide:
 * tratto 2,2 di base (2,4 per la sezione attiva, 2,6 per il «+»).
 */
type P = { size?: number; color: ColorValue; strokeWidth?: number };

function icon(draw: ReactNode) {
  return function Icon({ size = 24, color, strokeWidth = 2.2 }: P) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color as string} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {draw}
      </Svg>
    );
  };
}

export const HomeIcon = icon(<Path d="M3 10.2 12 3l9 7.2V20a1 1 0 0 1-1 1h-5v-6.5H9V21H4a1 1 0 0 1-1-1z" />);
export const BellIcon = icon(
  <>
    <Path d="M6 8a6 6 0 1 1 12 0c0 7 3 8.5 3 8.5H3S6 15 6 8" />
    <Path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </>,
);
export const UserIcon = icon(
  <>
    <Circle cx="12" cy="8" r="4" />
    <Path d="M4 21a8 8 0 0 1 16 0" />
  </>,
);
export const UsersIcon = icon(
  <>
    <Circle cx="9" cy="8" r="3.5" />
    <Path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <Path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" />
  </>,
);
export const TrophyIcon = icon(
  <>
    <Path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" />
    <Path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
  </>,
);
/** Scudo con la spunta: badge «Team AuraTracker» nel profilo degli admin (dalla 0.25.0). */
export const ShieldIcon = icon(
  <>
    <Path d="M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10z" />
    <Path d="m9 12 2 2 4-4" />
  </>,
);
export const PlusIcon = icon(<Path d="M12 5v14M5 12h14" />);
export const CommentIcon = icon(<Path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z" />);
export const LoaderIcon = icon(<Path d="M21 12a9 9 0 1 1-6.22-8.56" />);
export const SparkIcon = icon(
  <>
    <Path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z" />
    <Path d="M19 15v4M17 17h4" />
  </>,
);
export const SettingsIcon = icon(
  <>
    <Circle cx="12" cy="12" r="3" />
    <Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </>,
);
export const VideoIcon = icon(
  <>
    <Path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 11" />
    <Path d="M3 6h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z" />
  </>,
);
export const ArrowUpIcon = icon(<Path d="M12 19V5M5 12l7-7 7 7" />);
export const ArrowDownIcon = icon(<Path d="M12 5v14M19 12l-7 7-7-7" />);
export const BackIcon = icon(<Path d="m15 18-6-6 6-6" />);
export const ChevronRightIcon = icon(<Path d="m9 18 6-6-6-6" />);
export const CloseIcon = icon(<Path d="M18 6 6 18M6 6l12 12" />);
export const CameraIcon = icon(
  <>
    <Path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <Circle cx="12" cy="13" r="4" />
  </>,
);
export const ImageIcon = icon(
  <>
    <Path d="M5.5 3h13A2.5 2.5 0 0 1 21 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5v-13A2.5 2.5 0 0 1 5.5 3z" />
    <Circle cx="9" cy="9" r="2" />
    <Path d="m21 15-5-5L5 21" />
  </>,
);
export const ShareIcon = icon(
  <>
    <Path d="M12 3v12M7 8l5-5 5 5" />
    <Path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </>,
);
export const LinkIcon = icon(
  <>
    <Path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
    <Path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
  </>,
);
export const CheckIcon = icon(<Path d="M20 6 9 17l-5-5" />);
export const SearchIcon = icon(
  <>
    <Circle cx="11" cy="11" r="7" />
    <Path d="m20 20-3.5-3.5" />
  </>,
);
export const FlashIcon = icon(<Path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />);
export const FlashOffIcon = icon(
  <>
    <Path d="M10.5 6.2 13 2l-1 7h9l-3.2 3.9M14.3 16.7 11 22l1-8H3l4.6-5.6" />
    <Path d="m2 2 20 20" />
  </>,
);
export const SwitchCameraIcon = icon(
  <>
    <Path d="M11 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5M13 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5" />
    <Circle cx="12" cy="12" r="3" />
    <Path d="m18 22-3-3 3-3M6 2l3 3-3 3" />
  </>,
);
export const TrashIcon = icon(<Path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />);
export const HeartIcon = icon(
  <Path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z" />,
);
/** Cuore pieno: il tuo «mi piace» a un commento (dalla 0.17.0). */
export function HeartFilledIcon({ size = 24, color }: { size?: number; color: ColorValue }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color as string} stroke={color as string} strokeWidth={2.2} strokeLinejoin="round">
      <Path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z" />
    </Svg>
  );
}
export const SmilePlusIcon = icon(<Path d="M22 11v1a10 10 0 1 1-9-10M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01M16 5h6M19 2v6" />);
export const ClockIcon = icon(
  <>
    <Circle cx="12" cy="12" r="9" />
    <Path d="M12 7v5l3 2" />
  </>,
);
/** Tre puntini: altre azioni (dalla 0.26.0). */
export const MoreIcon = icon(
  <>
    <Circle cx="5" cy="12" r="1" />
    <Circle cx="12" cy="12" r="1" />
    <Circle cx="19" cy="12" r="1" />
  </>,
);
export const FlagIcon = icon(<Path d="M5 21V4M5 4h11l-2 4 2 4H5" />);
/** Matita: modificare la descrizione di un post (dalla 0.15.0). */
export const PencilIcon = icon(
  <>
    <Path d="M21.17 6.81a2.82 2.82 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z" />
    <Path d="m15 5 4 4" />
  </>,
);
/** Scatola dell'archivio: archiviare un post e «Archiviati» (dalla 0.14.0). */
export const ArchiveIcon = icon(
  <>
    <Rect x="2.5" y="3.5" width="19" height="5" rx="1.5" />
    <Path d="M4.5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V8.5M10 12.5h4" />
  </>,
);
export const BlockIcon = icon(
  <>
    <Circle cx="12" cy="12" r="9" />
    <Path d="m5.7 5.7 12.6 12.6" />
  </>,
);

const SPEAKER = "M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6a1.4 1.4 0 0 1-1 .4H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z";
export function PlayIcon({ size = 24, color }: { size?: number; color: ColorValue }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" fill={color as string} />
    </Svg>
  );
}
export const VolumeIcon = icon(
  <>
    <Path d={SPEAKER} />
    <Path d="M16 9a5 5 0 0 1 0 6M19.4 18.4a9 9 0 0 0 0-12.8" />
  </>,
);
export const VolumeOffIcon = icon(
  <>
    <Path d={SPEAKER} />
    <Path d="m22 9-6 6M16 9l6 6" />
  </>,
);

/** Il logo di Apple, pieno, per «Continua con Apple» (colore del testo del pulsante). */
export function AppleLogo({ size = 20, color }: { size?: number; color: ColorValue }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill={color as string}
        d="M16.37 1.43c0 1.14-.5 2.27-1.18 3.08-.74.9-1.99 1.57-2.99 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.57-2.27 1.21-2.98.8-.94 2.14-1.64 3.25-1.68.03.13.05.28.05.43zm4.56 15.71c-.03.07-.46 1.58-1.52 3.12-.94 1.34-1.94 2.71-3.43 2.71-1.52 0-1.9-.88-3.63-.88-1.7 0-2.3.91-3.67.91-1.38 0-2.33-1.26-3.43-2.8-1.29-1.82-2.32-4.63-2.32-7.28 0-4.28 2.8-6.55 5.55-6.55 1.45 0 2.68.95 3.6.95.87 0 2.22-1.01 3.9-1.01.61 0 2.89.06 4.37 2.19-.13.09-2.38 1.37-2.38 4.19 0 3.26 2.85 4.42 2.96 4.45z"
      />
    </Svg>
  );
}

/** La «G» di Google nei suoi quattro colori, per «Continua con Google». */
export function GoogleLogo({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}
/** Due riquadri uno sopra l'altro: post con più foto o video (come GalleryIcon della webapp 2.18.0). */
export const GalleryIcon = icon(
  <>
    <Rect x="7" y="7" width="14" height="14" rx="2.5" />
    <Path d="M17 3H5.5A2.5 2.5 0 0 0 3 5.5V17" />
  </>,
);
