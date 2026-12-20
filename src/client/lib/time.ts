import { configureClockResume } from "../../common/time";

/** L'orologio comune (src/common/time.ts) si riallinea quando la pagina torna visibile o in primo piano. */
configureClockResume((cb) => {
  const onVisible = () => {
    if (document.visibilityState === "visible") cb();
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", cb);
  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", cb);
  };
});

export { tickNow, timeAgo, useNow } from "../../common/time";
