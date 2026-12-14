/**
 * Tocco su una scheda della barra in basso quando ci sei già: la schermata ascolta e aggiorna i suoi dati
 * (come HOME_REFRESH_EVENT della webapp). Prima solo la Home; dalla 0.23.0 anche Amici, Classifica e Profilo.
 * `tab` è il nome della rotta nella barra: "(home)", "amici", "classifica", "profilo".
 */
const listeners = new Map<string, Set<() => void>>();

export function emitTabRefresh(tab: string) {
  for (const l of listeners.get(tab) ?? []) l();
}

export function onTabRefresh(tab: string, listener: () => void) {
  let set = listeners.get(tab);
  if (!set) listeners.set(tab, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

export const onHomeRefresh = (listener: () => void) => onTabRefresh("(home)", listener);
