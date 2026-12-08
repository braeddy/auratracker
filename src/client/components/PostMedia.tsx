import { useRef, useState } from "react";
import type { Post, PostMediaItem } from "../../shared/types";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";
import { MediaViewer } from "./MediaViewer";
import { cx } from "./ui";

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

/** Tutte le foto e i video del post, in ordine. Le versioni vecchie del worker mandano solo imageUrl. */
export function postMediaList(post: Post): PostMediaItem[] {
  if (post.media && post.media.length > 0) return post.media;
  return post.imageUrl ? [{ url: post.imageUrl, type: post.mediaType ?? "image" }] : [];
}

export function PostMedia({ post }: { post: Post }) {
  const media = postMediaList(post);
  if (media.length === 0) return null;
  if (media.length > 1) return <MediaCarousel media={media} />;
  return <SingleMedia item={media[0]!} />;
}

function SingleMedia({ item }: { item: PostMediaItem }) {
  const [open, setOpen] = useState(false);
  if (item.type === "video") {
    return (
      // #t=0.1 fa mostrare a iOS il primo fotogramma come anteprima
      <video
        src={`${item.url}#t=0.1`}
        controls
        playsInline
        preload="metadata"
        className={`mt-3 bg-black ${mediaSize}`}
        style={sizeStyle(item.url)}
        onLoadedMetadata={(e) => remember(item.url, e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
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
          src={item.url}
          alt="Foto del post"
          loading="lazy"
          className={`bg-fill ${mediaSize}`}
          style={sizeStyle(item.url)}
          onLoad={(e) => remember(item.url, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
        />
      </button>
      {open && <MediaViewer items={[{ src: item.url, alt: "Foto del post" }]} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Proporzioni del carosello: quelle del primo elemento, tra 4:5 (alto) e 1,91:1 (largo), come su Instagram. */
function carouselRatio(first: string): number {
  const s = knownSizes.get(first);
  if (!s) return 1;
  return Math.min(1.91, Math.max(0.8, s.w / s.h));
}

/**
 * Più foto o video (dalla 2.18.0): un carosello che si scorre col dito (scroll-snap), con il numero in alto a
 * destra («2/4»), i pallini sotto e, con il mouse, le frecce ai lati. Tutti i riquadri hanno le proporzioni del
 * primo; le foto lo riempiono, i video stanno interi su fondo nero. Toccare una foto la apre a tutto schermo,
 * dove si passa alle altre.
 */
function MediaCarousel({ media }: { media: PostMediaItem[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [ratio, setRatio] = useState(() => carouselRatio(media[0]!.url));
  const [open, setOpen] = useState<number | null>(null);
  const photos = media.map((m, i) => ({ ...m, i })).filter((m) => m.type === "image");

  const go = (i: number) => {
    const el = track.current;
    if (!el) return;
    const next = Math.max(0, Math.min(media.length - 1, i));
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };

  const learnFirst = (w: number, h: number) => {
    remember(media[0]!.url, w, h);
    setRatio(carouselRatio(media[0]!.url));
  };

  return (
    <div className="group/carousel relative mt-3" role="region" aria-roledescription="carosello" aria-label={`${media.length} foto e video`}>
      <div
        ref={track}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-xl bg-fill [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ aspectRatio: String(ratio), maxHeight: MAX_H }}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
      >
        {media.map((m, i) => (
          <div key={m.url} className="relative h-full w-full shrink-0 snap-center snap-always" aria-label={`${i + 1} di ${media.length}`} role="group">
            {m.type === "video" ? (
              <video
                src={`${m.url}#t=0.1`}
                controls
                playsInline
                preload="metadata"
                className="size-full bg-black object-contain"
                onLoadedMetadata={(e) => i === 0 && learnFirst(e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
                aria-label={`Video ${i + 1} di ${media.length}`}
              />
            ) : (
              <button type="button" className="block size-full" onClick={() => setOpen(i)} aria-label={`Apri la foto ${i + 1} di ${media.length} a tutto schermo`}>
                <img
                  src={m.url}
                  alt=""
                  loading={i === 0 ? "lazy" : "eager"}
                  draggable={false}
                  className="size-full object-cover select-none"
                  onLoad={(e) => i === 0 && learnFirst(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
                />
              </button>
            )}
          </div>
        ))}
      </div>

      <span aria-hidden className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-black/55 px-2.5 py-0.5 text-xs font-semibold text-white tabular-nums">
        {index + 1}/{media.length}
      </span>

      {/* frecce solo con il mouse: col dito si scorre */}
      {index > 0 && (
        <button
          type="button"
          onClick={() => go(index - 1)}
          aria-label="Foto precedente"
          className="absolute top-1/2 left-2 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-black opacity-0 shadow transition-opacity group-hover/carousel:opacity-100 focus-visible:opacity-100 pointer-fine:grid"
        >
          <ChevronLeftIcon className="size-5" />
        </button>
      )}
      {index < media.length - 1 && (
        <button
          type="button"
          onClick={() => go(index + 1)}
          aria-label="Foto successiva"
          className="absolute top-1/2 right-2 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-black opacity-0 shadow transition-opacity group-hover/carousel:opacity-100 focus-visible:opacity-100 pointer-fine:grid"
        >
          <ChevronRightIcon className="size-5" />
        </button>
      )}

      <div aria-hidden className="mt-2 flex justify-center gap-1.5">
        {media.map((m, i) => (
          <span key={m.url} className={cx("size-1.5 rounded-full transition-colors duration-200", i === index ? "bg-brand" : "bg-fill-strong")} />
        ))}
      </div>

      {open !== null && (
        <MediaViewer
          items={photos.map((p) => ({ src: p.url, alt: `Foto ${p.i + 1} di ${media.length}` }))}
          index={Math.max(0, photos.findIndex((p) => p.i === open))}
          onIndexChange={(k) => {
            const i = photos[k]?.i;
            if (i !== undefined) go(i);
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
