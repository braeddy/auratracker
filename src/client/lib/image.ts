/**
 * Ridimensiona e ricomprime un'immagine nel browser prima del caricamento:
 * file più leggeri e, ridisegnando su canvas, spariscono i metadati EXIF (es. posizione GPS).
 */
export async function prepareImage(file: File, opts: { maxSide: number; square?: boolean; quality?: number }): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Non riesco a leggere questa immagine. Prova con una foto JPG o PNG.");
  }
  let sx = 0;
  let sy = 0;
  let sw = bitmap.width;
  let sh = bitmap.height;
  if (opts.square) {
    const side = Math.min(sw, sh);
    sx = (sw - side) / 2;
    sy = (sh - side) / 2;
    sw = sh = side;
  }
  const scale = Math.min(1, opts.maxSide / Math.max(sw, sh));
  const w = Math.round(sw * scale);
  const h = Math.round(sh * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Il browser non riesce a elaborare l'immagine.");
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", opts.quality ?? 0.85));
  if (!blob) throw new Error("Il browser non riesce a elaborare l'immagine.");
  return blob;
}
