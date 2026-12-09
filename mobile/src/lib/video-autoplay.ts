import { useIsFocused } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { AppState, Dimensions, type ViewInstance } from "react-native";

/**
 * Video dei post (dalla 0.13.2): partono da soli, senza audio, quando almeno metà del riquadro è sullo schermo,
 * e si fermano quando escono (o la schermata non è più quella davanti, o l'app va in secondo piano).
 * L'audio è uno solo per tutta l'app: acceso su un video resta acceso sugli altri, come su Instagram.
 */

let soundOn = false;
const soundListeners = new Set<() => void>();
export function setVideoSound(on: boolean) {
  soundOn = on;
  soundListeners.forEach((l) => l());
}
export function useVideoSound() {
  return useSyncExternalStore(
    (l) => {
      soundListeners.add(l);
      return () => soundListeners.delete(l);
    },
    () => soundOn,
  );
}

/** Un solo controllo per tutti i video, ogni 300 ms: misura dove sta ognuno nella finestra. */
type Watched = { ref: RefObject<ViewInstance | null>; set: (visible: boolean, near: boolean) => void };
const watched = new Set<Watched>();
let timer: ReturnType<typeof setInterval> | null = null;
let appActive = AppState.currentState === "active";
AppState.addEventListener("change", (s) => {
  appActive = s === "active";
  tick();
});

function tick() {
  const win = Dimensions.get("window");
  for (const w of watched) {
    const node = w.ref.current;
    if (!node) {
      w.set(false, false);
      continue;
    }
    node.measureInWindow((x, y, width, height) => {
      if (!width || !height) return w.set(false, false);
      const visW = Math.min(x + width, win.width) - Math.max(x, 0);
      const visH = Math.min(y + height, win.height) - Math.max(y, 0);
      // «vicino»: entro uno schermo e mezzo sopra o sotto; solo questi tengono il video caricato
      const near = y + height > -win.height * 1.5 && y < win.height * 2.5;
      w.set(appActive && visW > 0 && visH > 0 && (visW * visH) / (width * height) >= 0.5, near);
    });
  }
}

/**
 * `onScreen`: il riquadro è almeno per metà sullo schermo, nella schermata davanti, con l'app aperta.
 * `near` (dalla 0.13.4): è entro uno schermo e mezzo da quello visibile. Solo allora il video si carica:
 * iPhone regge pochi video aperti insieme, e con tutti quelli del feed caricati alcuni restavano neri
 * con il ▶ sbarrato. Una schermata non davanti tiene `near` com'era, così tornando il video è già pronto.
 */
export function useOnScreen(ref: RefObject<ViewInstance | null>) {
  const focused = useIsFocused();
  const [visible, setVisible] = useState(false);
  const [near, setNear] = useState(false);
  const entry = useRef<Watched>({
    ref,
    set: (v, n) => {
      setVisible(v);
      setNear(n);
    },
  });
  useEffect(() => {
    if (!focused) {
      setVisible(false);
      return;
    }
    const w = entry.current;
    watched.add(w);
    if (!timer) timer = setInterval(tick, 300);
    tick();
    return () => {
      watched.delete(w);
      if (watched.size === 0 && timer) {
        clearInterval(timer);
        timer = null;
      }
    };
  }, [focused]);
  return { onScreen: focused && visible, near };
}
