import { useState } from "react";
import type { Post } from "../../shared/types";
import { MediaViewer } from "./MediaViewer";

/**
 * Foto (tocca per aprirla a tutto schermo) o video con i controlli nativi (schermo intero compreso).
 * Niente riquadro fisso: foto e video tengono le loro proporzioni, larghi al massimo quanto la scheda
 * e alti al massimo tre quarti dello schermo; quelli molto stretti restano centrati.
 */
const mediaSize = "mx-auto block h-auto w-auto max-w-full max-h-[min(75dvh,40rem)] rounded-xl";

/**
 * Le misure di foto e video già visti (dalla 2.10.2). Tornando al feed le schede si ridisegnano e una foto,
 * finché non è caricata di nuovo, è alta 0: tutto quello che sta sotto saliva e poi riscendeva. Con le misure
 * già note la foto occupa subito il suo spazio, con le stesse regole di `mediaSize`.
 */
const knownSizes = new Map<string, { w: number; h: number }>();
const MAX_H = "min(75dvh, 40rem)";

function sizeStyle(url: string): React.CSSProperties | undefined {
  const s = knownSizes.get(url);
  if (!s) return undefined;
  return { aspectRatio: `${s.w} / ${s.h}`, width: `min(100%, ${s.w}px, calc(${MAX_H} * ${s.w / s.h}))` };
}

function remember(url: string, w: number, h: number) {
  if (w > 0 && h > 0) knownSizes.set(url, { w, h });
}

export function PostMedia({ post }: { post: Post }) {
  const [open, setOpen] = useState(false);
  if (!post.imageUrl) return null;
  if (post.mediaType === "video") {
    return (
      // #t=0.1 fa mostrare a iOS il primo fotogramma come anteprima
      <video
        src={`${post.imageUrl}#t=0.1`}
        controls
        playsInline
        preload="metadata"
        className={`mt-3 bg-black ${mediaSize}`}
        style={sizeStyle(post.imageUrl)}
        onLoadedMetadata={(e) => remember(post.imageUrl!, e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
        aria-label="Video del post"
      />
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mx-auto mt-3 block w-fit max-w-full rounded-xl transition-transform duration-300 ease-spring active:scale-[.99]"
        aria-label="Apri la foto a tutto schermo"
      >
        <img
          src={post.imageUrl}
          alt="Foto del post"
          loading="lazy"
          className={`bg-fill ${mediaSize}`}
          style={sizeStyle(post.imageUrl)}
          onLoad={(e) => remember(post.imageUrl!, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
        />
      </button>
      {open && <MediaViewer src={post.imageUrl} alt="Foto del post" onClose={() => setOpen(false)} />}
    </>
  );
}
