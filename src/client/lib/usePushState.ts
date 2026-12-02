import { useCallback, useEffect, useState } from "react";
import { disablePush, enablePush, getPushState, type PushState } from "./push";

/** Stato delle notifiche push su questo dispositivo, con le azioni per attivarle/disattivarle. */
export function usePushState() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    getPushState().then(setState, () => setState("unsupported"));
  }, []);

  useEffect(() => {
    let alive = true;
    getPushState().then(
      (s) => alive && setState(s),
      () => alive && setState("unsupported"),
    );
    return () => {
      alive = false;
    };
  }, []);

  const run = useCallback(
    async (fn: () => Promise<void>) => {
      setBusy(true);
      setError(null);
      try {
        await fn();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Operazione non riuscita.");
      } finally {
        setBusy(false);
        refresh();
      }
    },
    [refresh],
  );

  return { state, busy, error, enable: () => run(enablePush), disable: () => run(disablePush) };
}
