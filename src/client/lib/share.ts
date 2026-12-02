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
