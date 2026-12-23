export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Condivisione nativa (iOS/Android); se non c'è, copia negli appunti. Restituisce "shared" | "copied" | "failed". */
export async function shareOrCopy(data: { title: string; text: string; url: string }) {
  if (navigator.share) {
    try {
      await navigator.share(data);
      return "shared" as const;
    } catch (err) {
      if ((err as Error).name === "AbortError") return "shared" as const;
    }
  }
  return (await copyText(data.url)) ? ("copied" as const) : ("failed" as const);
}

/** Condivide un file dal menu del telefono (dalla 2.37.0); dove non si può, lo scarica. Va chiamata subito dopo il tocco. */
export async function shareOrDownload(file: File) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared" as const;
    } catch (err) {
      if ((err as Error).name === "AbortError") return "shared" as const;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded" as const;
}
