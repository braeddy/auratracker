import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import type { useFeed } from "../../common/posts";

/** Quante pagine del feed caricare al massimo per trovare il post di una notifica. */
const MAX_PAGES = 8;
/** Per quanto tempo il post resta tenuto al centro mentre sopra si caricano foto e video. */
const HOLD_MS = 2500;
/** Quanto dura l'anello viola attorno al post. */
const FLASH_MS = 1600;

type Feed = ReturnType<typeof useFeed>;

const idOf = (postId: string) => `post-${postId}`;

/** Il fondo della barra in alto: sopra, il contenuto è coperto. */
export const visibleTop = () => Math.max(0, document.querySelector("header.edge-top")?.getBoundingClientRect().bottom ?? 0);

/** La parte dello schermo davvero libera: sotto la barra in alto e sopra la barra di navigazione in basso (solo sul telefono). */
function visibleArea(): { top: number; bottom: number } {
  const top = visibleTop();
  // ci sono due «Navigazione principale» (barra in basso del telefono e laterale del computer): conta quella visibile in basso
  let navTop = window.innerHeight;
  for (const nav of document.querySelectorAll<HTMLElement>('nav[aria-label="Navigazione principale"]')) {
    const r = nav.getBoundingClientRect();
    if (r.height > 0 && r.top > window.innerHeight / 2) navTop = Math.min(navTop, r.top - 8);
  }
  return { top, bottom: Math.min(window.innerHeight, navTop) };
}

/** Porta la scheda al centro della parte libera dello schermo; se è più alta, la mette subito sotto la barra in alto. */
function center(el: HTMLElement) {
  const area = visibleArea();
  const rect = el.getBoundingClientRect();
  const room = area.bottom - area.top;
  const offset = rect.height < room ? area.top + (room - rect.height) / 2 : area.top + 12;
  const top = Math.max(0, window.scrollY + rect.top - offset);
  if (Math.abs(top - window.scrollY) > 1) window.scrollTo({ top, behavior: "instant" });
}

/** Aspetta che React disegni la scheda (al massimo ~1 s). */
async function waitForElement(id: string, cancelled: () => boolean): Promise<HTMLElement | null> {
  for (let i = 0; i < 60 && !cancelled(); i++) {
    const el = document.getElementById(id);
    if (el) return el;
    await new Promise((r) => requestAnimationFrame(r));
  }
  return null;
}

/**
 * Da una notifica (`/?post=<id>`, dalla 2.7.0; rifatto nella 2.8.1 perché «non sempre al post giusto»):
 * - alla fine toglie il parametro, così indietro non riscorre;
 * - aggiorna il feed (in memoria poteva esserci una versione vecchia, senza il post nuovo) e, se il post
 *   non c'è, carica le pagine successive fino a MAX_PAGES;
 * - trovato il post, lo mette al centro dello schermo senza animazione e ce lo tiene per HOLD_MS mentre
 *   sopra si caricano foto e video (che prima lo spostavano) e se il ripristino dello scroll lo sposta;
 *   smette appena chi guarda tocca, usa la rotella o la tastiera;
 * - se il post non c'è nel feed (troppo vecchio, non più visibile), apre la sua pagina.
 * Restituisce l'id del post da evidenziare.
 */
export function useScrollToPost(feed: Feed): string | null {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const pending = params.get("post");
  const [flash, setFlash] = useState<string | null>(null);
  // refetch e fetchNextPage sono stabili (TanStack Query) e restituiscono i dati aggiornati
  const { refetch, fetchNextPage } = feed;

  useEffect(() => {
    if (!pending) return;
    let stop = false;
    const cancelled = () => stop;
    const cleanups: Array<() => void> = [];
    const clearParam = () =>
      setParams(
        (p) => {
          p.delete("post");
          return p;
        },
        { replace: true, preventScrollReset: true },
      );

    const inPages = (data: Feed["data"]) => !!data?.pages.some((p) => p.items.some((post) => post.id === pending));
    const hasMore = (data: Feed["data"]) => !!data?.pages.at(-1)?.nextCursor;

    void (async () => {
      let result = await refetch();
      for (let pages = result.data?.pages.length ?? 0; !inPages(result.data) && hasMore(result.data) && pages < MAX_PAGES; pages++) {
        if (cancelled()) return;
        result = await fetchNextPage();
      }
      if (cancelled()) return;
      if (!inPages(result.data)) {
        if (result.isSuccess) navigate(`/p/${pending}`, { replace: true });
        else clearParam();
        return;
      }

      const el = await waitForElement(idOf(pending), cancelled);
      if (cancelled()) return;
      if (!el) return clearParam();
      center(el);
      setFlash(pending);

      // tiene il post al centro mentre la pagina cambia altezza (foto e video che arrivano)
      const until = Date.now() + HOLD_MS;
      const release = () => {
        stop = true;
      };
      const feedEl = el.parentElement ?? document.body;
      const ro = new ResizeObserver(() => {
        if (!stop && Date.now() < until) center(el);
      });
      ro.observe(feedEl);
      const onLoad = () => !stop && Date.now() < until && center(el);
      // foto e video caricati, fine dell'animazione d'entrata delle schede e scroll non fatti dal dito
      // (il ripristino dello scroll del browser o del router arriva a volte dopo e riportava la pagina dov'era)
      document.addEventListener("load", onLoad, true);
      document.addEventListener("animationend", onLoad, true);
      window.addEventListener("scroll", onLoad, { passive: true });
      for (const ev of ["touchstart", "wheel", "keydown", "pointerdown"] as const) {
        window.addEventListener(ev, release, { passive: true, once: true });
        cleanups.push(() => window.removeEventListener(ev, release));
      }
      const t1 = setTimeout(() => setFlash((x) => (x === pending ? null : x)), FLASH_MS);
      const t2 = setTimeout(() => {
        ro.disconnect();
        clearParam();
      }, HOLD_MS);
      cleanups.push(
        () => ro.disconnect(),
        () => document.removeEventListener("load", onLoad, true),
        () => document.removeEventListener("animationend", onLoad, true),
        () => window.removeEventListener("scroll", onLoad),
        () => clearTimeout(t1),
        () => clearTimeout(t2),
      );
    })();

    return () => {
      stop = true;
      cleanups.forEach((c) => c());
    };
  }, [pending, navigate, refetch, fetchNextPage, setParams]);

  return flash;
}
