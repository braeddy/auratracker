import { useCallback, useRef, useState } from "react";
import { RefreshControl, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { tickNow } from "@/lib/time";
import { brand, useColors } from "@/theme/colors";

/**
 * Quanto resta visibile, al minimo, la rotellina dell'aggiornamento (dalla 0.7.0, richiesta dell'utente: «anche se
 * la pagina è già aggiornata l'animazione dell'aggiornamento si veda comunque completa»). Con i dati già in memoria
 * la risposta arriva in pochi millisecondi e la rotellina spariva di scatto, prima ancora di comparire del tutto:
 * così si vede sempre il giro intero, e la pagina torna su con la sua animazione (come i 0,6 s della webapp).
 */
export const REFRESH_MIN_MS = 900;
/**
 * Di quanto tirare oltre il bordo alto perché parta l'aggiornamento (dalla 0.8.0, richiesta dell'utente: «lo scroll
 * necessario per l'aggiornamento è troppo, accorcialo»). La soglia di iOS non si può cambiare ed è circa il doppio:
 * qui si guarda lo scroll mentre il dito tira e si fa partire `refresh()` da soli, una volta per trascinamento.
 */
export const PULL_TRIGGER = 60;
/** Oltre questo la rotellina si chiude comunque (rete appesa); i dati arrivano poi da soli. */
const REFRESH_MAX_MS = 15_000;

/**
 * Tira giù per aggiornare, uguale in tutte le schermate: `task` ricarica i dati della pagina, `offset` è dove
 * comincia il contenuto (sotto la TopBar). Restituisce il `refreshControl` da dare alla lista e `refresh()` per
 * farlo partire senza trascinare (il tocco su «Home» quando sei già lì). Gli errori non fermano l'animazione:
 * le pagine li mostrano già da sole. Un secondo aggiornamento mentre il primo gira non parte.
 */
export function usePullRefresh(task: () => Promise<unknown>, offset: number) {
  const c = useColors();
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);
  const latest = useRef(task);
  latest.current = task;

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setRefreshing(true);
    const started = Date.now();
    try {
      // una richiesta rimasta appesa non deve bloccare per sempre gli aggiornamenti di questa schermata
      await Promise.race([latest.current(), new Promise((r) => setTimeout(r, REFRESH_MAX_MS))]);
    } catch {
      // l'errore lo mostra la pagina (ErrorBox), qui conta solo chiudere l'animazione
    } finally {
      // i post già visti non cambiano: senza questo il loro «tempo fa» resterebbe vecchio (dalla 0.16.1)
      tickNow();
      const rest = REFRESH_MIN_MS - (Date.now() - started);
      if (rest > 0) await new Promise((r) => setTimeout(r, rest));
      busy.current = false;
      setRefreshing(false);
    }
  }, []);

  // il dito è giù e non ha ancora fatto partire un aggiornamento in questo trascinamento
  const armed = useRef(false);
  type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;
  /** Le prop di scorrimento per la lista: `onScroll` e `onBeginDrag` della pagina restano. */
  const scrollProps = (onScroll?: (e: ScrollEvent) => void, onBeginDrag?: () => void) => ({
    onScrollBeginDrag: () => {
      armed.current = true;
      onBeginDrag?.();
    },
    onScrollEndDrag: () => {
      armed.current = false;
    },
    onScroll: (e: ScrollEvent) => {
      onScroll?.(e);
      const { contentOffset, contentInset } = e.nativeEvent;
      if (armed.current && contentOffset.y + (contentInset?.top ?? 0) < -PULL_TRIGGER) {
        armed.current = false;
        void refresh();
      }
    },
  });

  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.brandInk} colors={[brand.hex]} progressViewOffset={offset} />;
  return { refreshing, refresh, refreshControl, scrollProps };
}
