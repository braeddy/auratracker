import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useWindowDimensions, type FlatList } from "react-native";
import type { Post } from "@shared/types";
import type { useFeed } from "@common/posts";

/** Quante pagine del feed caricare al massimo per trovare il post di una notifica. */
const MAX_PAGES = 8;
/** Per quanto tempo il post resta tenuto al suo posto mentre sopra si caricano foto e video. */
const HOLD_MS = 2500;
/** Quanto dura l'anello viola attorno al post. */
export const FLASH_MS = 1600;

type Feed = ReturnType<typeof useFeed>;

/**
 * Da una notifica (`/?post=<id>`), come useScrollToPost della webapp: aggiorna il feed (in memoria poteva mancare
 * il post nuovo), carica fino a MAX_PAGES pagine finché lo trova, lo mette al centro della parte libera dello schermo
 * (tra la barra in alto e la capsula in basso; se è più alto, subito sotto la barra) senza animazione e ce lo tiene
 * per HOLD_MS mentre le foto si caricano, finché non tocchi. Se non c'è nel feed apre la sua pagina. Alla fine toglie
 * il parametro. `heights` sono le altezze delle schede misurate dalla lista; `touched()` dice se il dito ha già
 * mosso la lista. Restituisce l'id del post da evidenziare.
 */
export function useScrollToPost({
  list,
  feed,
  heights,
  top,
  bottom,
  touched,
}: {
  list: RefObject<FlatList<Post> | null>;
  feed: Feed;
  heights: RefObject<Map<string, number>>;
  top: number;
  bottom: number;
  touched: RefObject<boolean>;
}) {
  const { post: target } = useLocalSearchParams<{ post?: string }>();
  const { height: screen } = useWindowDimensions();
  const [flash, setFlash] = useState<string | null>(null);
  const feedRef = useRef(feed);
  feedRef.current = feed;

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const place = (index: number) => {
      const room = screen - top - bottom;
      const h = heights.current.get(target);
      const viewOffset = h !== undefined && h < room ? top + (room - h) / 2 : top + 12;
      list.current?.scrollToIndex({ index, viewPosition: 0, viewOffset, animated: false });
    };

    void (async () => {
      const f = feedRef.current;
      let data = (await f.refetch()).data;
      const more = () => !!data?.pages.at(-1)?.nextCursor;
      let posts = data?.pages.flatMap((p) => p.items) ?? [];
      while (!cancelled && !posts.some((p) => p.id === target) && more() && (data?.pages.length ?? 0) < MAX_PAGES) {
        data = (await feedRef.current.fetchNextPage()).data;
        posts = data?.pages.flatMap((p) => p.items) ?? [];
      }
      if (cancelled) return;
      const index = posts.findIndex((p) => p.id === target);
      if (index < 0) {
        router.setParams({ post: undefined });
        router.push(`/p/${target}`);
        return;
      }
      touched.current = false;
      setFlash(target);
      // la lista deve aver disegnato le pagine nuove: si riprova finché non tocchi, poi si tiene fermo per HOLD_MS
      for (const ms of [50, 250, 600, 1000, 1600, HOLD_MS]) {
        timers.push(setTimeout(() => !cancelled && !touched.current && place(index), ms));
      }
      timers.push(setTimeout(() => !cancelled && setFlash(null), FLASH_MS + 300));
      timers.push(setTimeout(() => !cancelled && router.setParams({ post: undefined }), HOLD_MS + 100));
    })();

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
    // si riparte solo quando arriva un post nuovo da raggiungere
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return flash;
}
