import { configureClockResume } from "@common/time";
import { AppState } from "react-native";

/** L'orologio comune (src/common/time.ts, dall'app 0.28.0) si riallinea quando l'app torna in primo piano. */
configureClockResume((cb) => {
  const sub = AppState.addEventListener("change", (s) => {
    if (s === "active") cb();
  });
  return () => sub.remove();
});

export { tickNow, timeAgo, useNow } from "@common/time";
