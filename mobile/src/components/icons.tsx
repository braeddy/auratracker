import type { ReactNode } from "react";
import type { ColorValue } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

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
export const CloseIcon = icon(<Path d="M18 6 6 18M6 6l12 12" />);
export const TrashIcon = icon(<Path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />);
