import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";
import { visibleTop } from "./useScrollToPost";

/** Per quanto tempo, tornati indietro (e dopo che il feed ha finito di aggiornarsi), il post resta tenuto al suo posto. */
const HOLD_MS = 2500;
/** Al massimo, anche con una connessione lentissima. */
const MAX_HOLD_MS = 12_000;
const keyOf = (locationKey: string) => `aura:feed-pos:${locationKey}`;

interface Anchor {
  /** id dell'elemento della scheda (`post-<id>`) */
  id: string;
  /** distanza del suo bordo alto dal fondo della barra in alto */
  offset: number;
}

/**
 * La scheda da cui ripartire: la prima che comincia sotto la barra in alto. Se una scheda lunga occupa tutto lo
 * schermo, quella. Meglio una scheda che comincia in vista che una quasi tutta sopra: se dentro quella sopra una
 * foto cambia altezza, quello che si vede si sposterebbe lo stesso.
 */
function currentAnchor(): Anchor | null {
  const top = visibleTop();
  let covering: Anchor | null = null;
  for (const el of document.querySelectorAll<HTMLElement>('section[aria-label="Feed"] [id^="post-"]')) {
    const r = el.getBoundingClientRect();
    if (r.bottom <= top + 1) continue;
    if (r.top >= top - 1) return r.top < window.innerHeight ? { id: el.id, offset: r.top - top } : (covering ?? { id: el.id, offset: r.top - top });
    covering ??= { id: el.id, offset: r.top - top };
  }
  return covering;
}

function place(el: HTMLElement, offset: number) {
  const delta = el.getBoundingClientRect().top - (visibleTop() + offset);
  if (Math.abs(delta) > 1) window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior: "instant" });
}

/**
 * Tornando indietro dalla pagina di un post, il feed riparte dal post dove eri (dalla 2.10.2; richiesta
 * dell'utente: «quando torni indietro sei in un punto non corretto»).
 *
 * `ScrollRestoration` rimette la stessa posizione in pixel, ma nel frattempo sopra può cambiare tutto: post
 * nuovi arrivati mentre leggevi (al ritorno il feed si aggiorna), foto che si ricaricano, schede che cambiano
 * altezza. Chrome lo compensa da solo (scroll anchoring); Safari, quindi l'iPhone, no. Qui si ricorda quale
 * scheda era in cima e a che distanza dalla barra, e al ritorno (navigazione «indietro», stessa voce della
 * cronologia) la si rimette lì e ce la si tiene per HOLD_MS, finché la pagina smette di cambiare. Smette subito
 * appena chi guarda tocca o scorre.
 */
export function useFeedScrollMemory(ready: boolean, fetching: boolean) {
  const location = useLocation();
  const navType = useNavigationType();
  // mentre il feed si aggiorna (al ritorno, se i dati hanno più di 15 s) la scheda va tenuta ferma: i post nuovi arrivano dopo
  const settledAt = useRef(0); // lo imposta l'effetto qui sotto, che gira prima di quello del ripristino
  useEffect(() => {
    settledAt.current = fetching ? Infinity : Date.now();
  }, [fetching]);

  // Ricorda la scheda in cima a ogni scroll (al massimo una volta per fotogramma): quando si apre un post
  // la Home sparisce e non c'è più niente da misurare.
  useEffect(() => {
    const key = keyOf(location.key);
    let frame = 0;
    const save = () => {
      frame = 0;
      // la Home è già stata tolta (lo scroll in cima della pagina nuova): non toccare quello che c'è
      if (!document.querySelector('section[aria-label="Feed"]')) return;
      const a = currentAnchor();
      try {
        if (a && window.scrollY > 0) sessionStorage.setItem(key, JSON.stringify(a));
        else sessionStorage.removeItem(key);
      } catch {
        // pazienza: resta il ripristino normale
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(save);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [location.key]);

  // Al ritorno: rimette la scheda dov'era e ce la tiene mentre il feed si aggiorna e le foto si caricano.
  useEffect(() => {
    // gira una volta per visita: le dipendenze non cambiano finché si resta sulla Home (in sviluppo StrictMode
    // la fa girare due volte, e la seconda deve ripartire: per questo niente segno di «già fatto»)
    if (!ready || navType !== "POP") return;
    if (new URLSearchParams(location.search).has("post")) return; // da una notifica pensa a tutto useScrollToPost
    let anchor: Anchor | null;
    try {
      anchor = JSON.parse(sessionStorage.getItem(keyOf(location.key)) ?? "null") as Anchor | null;
    } catch {
      anchor = null;
    }
    if (!anchor) return;
    const { id, offset } = anchor;

    let stop = false;
    const started = Date.now();
    const holding = () => !stop && Date.now() - started < MAX_HOLD_MS && Date.now() - settledAt.current < HOLD_MS;
    const hold = () => {
      if (!holding()) return;
      const el = document.getElementById(id);
      if (el) place(el, offset);
    };
    const release = () => {
      stop = true;
    };
    hold();
    // il ripristino di React Router arriva nello stesso giro: riposiziona anche al fotogramma dopo
    const raf = requestAnimationFrame(hold);
    const feed = document.querySelector('section[aria-label="Feed"]');
    const ro = new ResizeObserver(hold);
    if (feed) ro.observe(feed);
    document.addEventListener("load", hold, true);
    document.addEventListener("animationend", hold, true);
    window.addEventListener("scroll", hold, { passive: true });
    const userEvents = ["touchstart", "wheel", "keydown", "pointerdown"] as const;
    for (const ev of userEvents) window.addEventListener(ev, release, { passive: true, once: true });
    // finito di tenere: smette di ascoltare (controlla ogni mezzo secondo)
    const timer = setInterval(() => {
      if (!holding()) release();
    }, 500);
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      clearInterval(timer);
      ro.disconnect();
      document.removeEventListener("load", hold, true);
      document.removeEventListener("animationend", hold, true);
      window.removeEventListener("scroll", hold);
      for (const ev of userEvents) window.removeEventListener(ev, release);
    };
  }, [ready, navType, location.key, location.search]);
}
