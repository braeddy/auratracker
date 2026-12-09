import { createVideoPlayer, type VideoThumbnail } from "expo-video";
import { useEffect, useState } from "react";
import { authSource } from "@/components/ui";

/**
 * Anteprime dei video (dalla 0.13.4): un fotogramma preso dal video stesso, per i riquadri della griglia
 * del profilo (prima erano neri) e da mostrare nel feed finché il video non ha il primo fotogramma.
 * Si fanno al massimo due alla volta, con un player senza vista che poi si chiude, e restano in memoria
 * finché l'app è aperta (i file sono immutabili: la stessa chiave è sempre lo stesso video).
 */

const thumbs = new Map<string, VideoThumbnail | null>();
const waiting = new Map<string, Set<(t: VideoThumbnail | null) => void>>();
const queue: string[] = [];
let running = 0;
const MAX_RUNNING = 2;
const TIMEOUT_MS = 15_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Il fotogramma si chiede direttamente all'asset (AVAssetImageGenerator su iPhone), senza aspettare che il player
 * sia «pronto»: un player senza vista a volte restava fermo su «loading» per sempre. Finché il player non ha
 * ancora l'elemento la risposta è vuota, quindi si riprova ogni 300 ms fino a 15 s.
 */
async function make(url: string): Promise<VideoThumbnail | null> {
  const player = createVideoPlayer(authSource(url));
  player.muted = true;
  const until = Date.now() + TIMEOUT_MS;
  let errors = 0;
  try {
    while (Date.now() < until) {
      try {
        // un attimo dopo l'inizio: il fotogramma 0 di molti video è nero
        const [frame] = await player.generateThumbnailsAsync([0.3], { maxWidth: 360 });
        if (frame) return frame;
      } catch {
        if (++errors >= 2) return null;
      }
      await sleep(300);
    }
    return null;
  } finally {
    player.release();
  }
}

function pump() {
  while (running < MAX_RUNNING && queue.length) {
    const url = queue.shift()!;
    running++;
    void make(url).then((t) => {
      running--;
      // un errore non resta in memoria: alla prossima apertura si riprova
      if (t) thumbs.set(url, t);
      waiting.get(url)?.forEach((cb) => cb(t));
      waiting.delete(url);
      pump();
    });
  }
}

/** Anteprima già pronta, se c'è (senza chiederla). */
export function cachedVideoThumb(url: string) {
  return thumbs.get(url) ?? null;
}

/** L'anteprima del video: null finché non c'è (o se il video non si apre). */
export function useVideoThumb(url: string | null | undefined) {
  const [thumb, setThumb] = useState<VideoThumbnail | null>(() => (url ? (thumbs.get(url) ?? null) : null));
  useEffect(() => {
    if (!url) return;
    const have = thumbs.get(url);
    if (have) {
      setThumb(have);
      return;
    }
    let alive = true;
    const cb = (t: VideoThumbnail | null) => {
      if (alive) setThumb(t);
    };
    let set = waiting.get(url);
    if (!set) {
      set = new Set();
      waiting.set(url, set);
      queue.push(url);
    }
    set.add(cb);
    pump();
    return () => {
      alive = false;
      waiting.get(url)?.delete(cb);
    };
  }, [url]);
  return thumb;
}
