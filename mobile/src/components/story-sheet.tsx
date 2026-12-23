import { useInviteUrl } from "@common/invites";
import { STORY_DEFAULTS, storyContent, storyPhoto, type StoryOptions } from "@shared/story";
import type { Post } from "@shared/types";
import * as Clipboard from "expo-clipboard";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useRef, useState } from "react";
import { Alert, View, useWindowDimensions, type ViewInstance } from "react-native";
import { captureRef } from "react-native-view-shot";
import { Sheet } from "@/components/admin-ui";
import { CheckIcon, LinkIcon, ShareIcon } from "@/components/icons";
import { Toggle } from "@/components/settings-ui";
import { STORY_HEIGHT, STORY_WIDTH, StoryCard } from "@/components/story-card";
import { Button, Txt } from "@/components/ui";
import { useColors } from "@/theme/colors";

/** Anteprima del post come immagine per le storie (StorySheet della webapp, dalla 0.33.0). */
export function StorySheet({ visible, post, meId, onClose }: { visible: boolean; post: Post; meId: string; onClose: () => void }) {
  return (
    <Sheet visible={visible} title="Condividi il post" onClose={onClose}>
      {visible ? <StoryEditor post={post} meId={meId} /> : null}
    </Sheet>
  );
}

function StoryEditor({ post, meId }: { post: Post; meId: string }) {
  const c = useColors();
  const { height } = useWindowDimensions();
  const inviteUrl = useInviteUrl(meId);
  const [options, setOptions] = useState<StoryOptions>(STORY_DEFAULTS);
  const [ready, setReady] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const card = useRef<ViewInstance>(null);
  const content = storyContent(post, meId, options);
  const canShowPhoto = storyPhoto(post, meId) !== null;
  const photoStaysOut = post.people.length > 1 && !!post.imageUrl;
  const previewHeight = Math.round(height * 0.38);
  const scale = previewHeight / STORY_HEIGHT;
  const set = (key: keyof StoryOptions) => (value: boolean) => setOptions((o) => ({ ...o, [key]: value }));

  const share = () => {
    setSharing(true);
    captureRef(card, { format: "png", result: "tmpfile" })
      .then(async (uri) => {
        // il menu del telefono mostra il nome del file: quello provvisorio è una sigla a caso
        const image = new File(Paths.cache, "auratracker.png");
        await new File(uri.startsWith("file:") ? uri : `file://${uri}`).move(image, { overwrite: true });
        await Sharing.shareAsync(image.uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: "Condividi il post" });
      })
      .catch(() => Alert.alert("Non riesco a condividere l'immagine", "Riprova tra poco."))
      .finally(() => setSharing(false));
  };
  const copy = () => {
    Clipboard.setStringAsync(inviteUrl).then(
      () => setCopied(true),
      () => Alert.alert("Non riesco a copiare il link", "Riprova tra poco."),
    );
  };

  const divider = <View style={{ height: 1, backgroundColor: c.line }} />;
  return (
    <>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Anteprima: ${content.title}, ${content.aura} ${content.givers}`}
        style={{ alignSelf: "center", width: STORY_WIDTH * scale, height: previewHeight, borderRadius: 16, overflow: "hidden" }}
      >
        <View style={{ position: "absolute", left: 0, top: 0, width: STORY_WIDTH, height: STORY_HEIGHT, transformOrigin: "top left", transform: [{ scale }] }}>
          {/* con un'altra foto o senza nome la scheda riparte da capo e torna pronta quando ha ricaricato tutto */}
          <StoryCard key={`${options.photo}-${options.name}`} ref={card} content={content} qrUrl={options.qr ? inviteUrl : null} onReady={setReady} />
        </View>
      </View>
      <View style={{ marginTop: 16, borderRadius: 16, overflow: "hidden", backgroundColor: c.card }}>
        {canShowPhoto ? (
          <>
            <Toggle label="Mostra la foto" checked={options.photo} onChange={set("photo")} />
            {divider}
          </>
        ) : null}
        <Toggle label="Mostra il mio nome" checked={options.name} onChange={set("name")} />
        {divider}
        <Toggle label="Mostra il QR" hint="Porta al tuo invito su AuraTracker." checked={options.qr} onChange={set("qr")} />
      </View>
      <Txt style={{ marginTop: 12, paddingHorizontal: 4, fontSize: 14, lineHeight: 20, color: c.muted }}>
        {content.photoUrl
          ? "Fuori da AuraTracker la vede chiunque: controlla che nel racconto e nella foto non ci sia chi non vorrebbe."
          : "Fuori da AuraTracker la vede chiunque: controlla che nel racconto non ci sia chi non vorrebbe."}
        {photoStaysOut ? " Nel post ci sono anche altri, quindi le foto non escono." : ""}
      </Txt>
      <View style={{ marginTop: 16, gap: 8 }}>
        <Button title="Condividi" icon={<ShareIcon size={20} color="#fff" />} loading={sharing} disabled={!ready} onPress={share} />
        <Button
          title={copied ? "Link copiato" : "Copia link"}
          variant="secondary"
          icon={copied ? <CheckIcon size={20} color={c.ink} /> : <LinkIcon size={20} color={c.ink} />}
          onPress={copy}
        />
      </View>
      <Txt style={{ marginTop: 8, paddingHorizontal: 4, fontSize: 14, lineHeight: 20, color: c.muted }}>Nelle storie di Instagram puoi incollarlo nell'adesivo «Link».</Txt>
    </>
  );
}
