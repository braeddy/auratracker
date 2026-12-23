import { useEffect, useMemo, useState } from "react";
import { useInviteUrl } from "../../common/invites";
import { STORY, STORY_DEFAULTS, storyContent, storyPhoto, type StoryContent, type StoryOptions } from "../../shared/story";
import type { Post, UserPublic } from "../../shared/types";
import { copyText, shareOrDownload } from "../lib/share";
import { drawStory } from "../lib/storyImage";
import { useToast } from "../lib/toast";
import { BottomSheet } from "./BottomSheet";
import { CheckIcon, LinkIcon, ShareIcon } from "./icons";
import { Button, Spinner, Toggle } from "./ui";

/** Anteprima del post come immagine per le storie (dalla 2.37.0): si sceglie cosa mostrare, poi si condivide. */
export function StorySheet({ post, me, onClose }: { post: Post; me: Pick<UserPublic, "id">; onClose: () => void }) {
  const toast = useToast();
  const inviteUrl = useInviteUrl(me.id);
  const [options, setOptions] = useState<StoryOptions>(STORY_DEFAULTS);
  const [image, setImage] = useState<{ file: File; url: string; of: StoryContent; qrUrl: string | null } | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const content = useMemo(() => storyContent(post, me.id, options), [post, me.id, options]);
  const canShowPhoto = storyPhoto(post, me.id) !== null;
  const qrUrl = options.qr ? inviteUrl : null;
  // mentre si ridisegna resta l'anteprima di prima, ma non si può condividere
  const ready = image?.of === content && image.qrUrl === qrUrl;
  const photoStaysOut = post.people.length > 1 && !!post.imageUrl;

  // si disegna subito, non al tocco su «Condividi»: Safari apre il menu solo se il file è già pronto
  useEffect(() => {
    let stale = false;
    drawStory(content, qrUrl).then(
      (blob) => {
        if (stale) return;
        setFailed(false);
        setImage({ file: new File([blob], "auratracker.png", { type: "image/png" }), url: URL.createObjectURL(blob), of: content, qrUrl });
      },
      () => {
        if (stale) return;
        setImage(null);
        setFailed(true);
      },
    );
    return () => {
      stale = true;
    };
  }, [content, qrUrl]);
  useEffect(() => {
    if (image) return () => URL.revokeObjectURL(image.url);
  }, [image]);

  const set = (key: keyof StoryOptions) => (value: boolean) => setOptions((o) => ({ ...o, [key]: value }));
  const share = async () => {
    if (!image || !ready) return;
    if ((await shareOrDownload(image.file)) === "downloaded") {
      onClose();
      toast({ message: "Immagine scaricata." });
    }
  };
  const copy = async () => {
    if (await copyText(inviteUrl)) setCopied(true);
    else toast({ message: "Non riesco a copiare il link." });
  };

  return (
    <BottomSheet title="Condividi il post" label="Condividi il post come immagine" onClose={onClose}>
      <div className="mx-auto grid h-[42dvh] max-w-full place-items-center overflow-hidden rounded-2xl bg-[#1a1530]" style={{ aspectRatio: `${STORY.width} / ${STORY.height}` }}>
        {image ? (
          <img src={image.url} alt={`Anteprima: ${content.title}, ${content.aura} ${content.givers}`} className="size-full object-contain" />
        ) : failed ? (
          <p className="px-4 text-center text-base text-white/75">Non riesco a creare l'immagine.</p>
        ) : (
          <Spinner className="text-white" />
        )}
      </div>
      <div className="mt-4 divide-y divide-line overflow-hidden rounded-2xl bg-card">
        {canShowPhoto && <Toggle label="Mostra la foto" checked={options.photo} onChange={set("photo")} />}
        <Toggle label="Mostra il mio nome" checked={options.name} onChange={set("name")} />
        <Toggle label="Mostra il QR" hint="Porta al tuo invito su AuraTracker." checked={options.qr} onChange={set("qr")} />
      </div>
      <p className="mt-3 px-1 text-sm text-muted">
        {content.photoUrl
          ? "Fuori da AuraTracker la vede chiunque: controlla che nel racconto e nella foto non ci sia chi non vorrebbe."
          : "Fuori da AuraTracker la vede chiunque: controlla che nel racconto non ci sia chi non vorrebbe."}
        {photoStaysOut && " Nel post ci sono anche altri, quindi le foto non escono."}
      </p>
      <div className="mt-4 space-y-2">
        <Button className="w-full" disabled={!ready} onClick={() => void share()}>
          <ShareIcon className="size-5" />
          Condividi
        </Button>
        <Button variant="secondary" className="w-full" onClick={() => void copy()}>
          {copied ? <CheckIcon className="size-5" /> : <LinkIcon className="size-5" />}
          {copied ? "Link copiato" : "Copia link"}
        </Button>
      </div>
      <p className="mt-2 px-1 text-sm text-muted">Nelle storie di Instagram puoi incollarlo nell'adesivo «Link».</p>
    </BottomSheet>
  );
}
