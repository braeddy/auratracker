import { useState } from "react";
import type { Post } from "../../shared/types";
import { MediaViewer } from "./MediaViewer";

/** Foto (tocca per aprirla a tutto schermo) o video con i controlli nativi (schermo intero compreso). */
export function PostMedia({ post }: { post: Post }) {
  const [open, setOpen] = useState(false);
  if (!post.imageUrl) return null;
  if (post.mediaType === "video") {
    return (
      <div className="mt-3 overflow-hidden rounded-2xl bg-black">
        {/* #t=0.1 fa mostrare a iOS il primo fotogramma come anteprima */}
        <video src={`${post.imageUrl}#t=0.1`} controls playsInline preload="metadata" className="max-h-[28rem] w-full" aria-label="Video del post" />
      </div>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-3 block w-full overflow-hidden rounded-2xl bg-ink-850" aria-label="Apri la foto a tutto schermo">
        <img src={post.imageUrl} alt="Foto del post" loading="lazy" className="max-h-96 w-full object-cover" />
      </button>
      {open && <MediaViewer src={post.imageUrl} alt="Foto del post" onClose={() => setOpen(false)} />}
    </>
  );
}
