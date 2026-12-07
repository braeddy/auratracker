/** Tocco su «Home» quando sei già nella Home: la Home ascolta e aggiorna il feed (come HOME_REFRESH_EVENT della webapp). */
const listeners = new Set<() => void>();

export function emitHomeRefresh() {
  for (const l of listeners) l();
}

export function onHomeRefresh(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
