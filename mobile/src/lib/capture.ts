import { useEffect, useRef } from "react";

/** Una foto o un video scelto per un post: dalla galleria, dalla libreria di sistema o dalla nostra fotocamera. */
export interface PickedMedia {
  uri: string;
  type: "image" | "video";
  width: number;
  height: number;
  mimeType?: string;
  fileSize?: number;
  /** Miniatura già pronta (`ph://…` del rullino su iPhone), per mostrarla accanto a «Scatta». */
  thumb?: string;
  /** L'id nel rullino, se viene da lì: la foto scelta non si ripete tra le recenti. */
  assetId?: string;
}

type Listener = (m: PickedMedia) => void;
const listeners = new Set<Listener>();

/** La schermata della fotocamera consegna qui quello che hai scattato, poi torna indietro. */
export function deliverCapture(m: PickedMedia) {
  listeners.forEach((fn) => fn(m));
}

/** Il nuovo post riceve lo scatto (la fotocamera è un'altra schermata, sopra). */
export function useCaptureListener(fn: Listener) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    const l: Listener = (m) => ref.current(m);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
}
