import { formatFull } from "@shared/aura";
import { joinNames } from "@shared/people";
import { REACTIONS_PER_USER_MAX } from "@shared/emoji";
import { REACTIONS } from "@shared/schemas";
import type { Post, PostMediaItem } from "@shared/types";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View, useWindowDimensions, type ScrollViewInstance, type TextStyle, type ViewInstance } from "react-native";
import { useCurrentUser } from "@/lib/auth";
import { useGiveAura } from "@common/posts";
import { postMediaList } from "@/lib/media";
import { useOpenProfile } from "@/lib/profile-link";
import { useToggleReaction } from "@common/social";
import { formatCompact } from "@/lib/format";
import { usePrefs } from "@/lib/prefs";
import { setVideoSound, useOnScreen, useVideoSound } from "@/lib/video-autoplay";
import { cachedVideoThumb } from "@/lib/video-thumbs";
import { timeAgo, useNow } from "@/lib/time";
import { font, hero, useColors } from "@/theme/colors";
import { CommentIcon, PlayIcon, SmilePlusIcon, SparkIcon, VolumeIcon, VolumeOffIcon } from "./icons";
import { EmojiPicker } from "./emoji-picker";
import { showToast } from "./toast";
import { AuraPicker, type VoteParse } from "./aura-picker";
import { MediaConsentBox } from "./media-consent";
import { MediaViewer } from "./media-viewer";
import { authSource, Avatar, Button, ErrorBox, scaleText, Txt } from "./ui";
import { UserName } from "./badges";

/**
 * Scheda del post del feed, copiata da PostCard.tsx della webapp: persone e autore, testo, foto o video,
 * aura guadagnata o persa, la tua aura (da dare, cambiare o togliere, dalla 0.2.0), reazioni e commenti.
 * Un tocco sulla scheda apre il post (/p/:id), tranne che su pulsanti, foto, video e modulo dell'aura.
 */
const firstName = (name: string) => name.split(" ")[0]!;

/** Aura con il segno, verde se positiva e rossa se negativa (AuraNumber colored della webapp, formato compatto). */
export function AuraNumber({ value, style, up, down }: { value: string; style?: TextStyle; up?: string; down?: string }) {
  const c = useColors();
  const prefs = usePrefs();
  const v = BigInt(value);
  const color = v > 0n ? (up ?? c.upInk) : v < 0n ? (down ?? c.downInk) : c.muted;
  return (
    <Text accessibilityLabel={`${formatFull(v, true)} aura`} style={scaleText([font, { color, fontWeight: "800", fontVariant: ["tabular-nums"] }, style], prefs.textSize / 100)}>
      {prefs.fullNumbers ? formatFull(v, true) : formatCompact(v, true)}
    </Text>
  );
}

/** Foto profilo delle persone: una sola grande, o le prime due sovrapposte (con «+N» se sono di più). */
function PeopleAvatars({ post, onDark }: { post: Post; onDark: boolean }) {
  const c = useColors();
  const [first, second] = post.people;
  if (!second) return <Avatar user={first!} size={52} />;
  const more = post.people.length - 2;
  const ring = { borderWidth: 2, borderColor: onDark ? "#211a3a" : c.card };
  return (
    <View style={{ width: 52, height: 52 }}>
      <Avatar user={first!} size={36} style={[{ position: "absolute", top: 0, left: 0 }, ring]} />
      <Avatar user={second} size={36} style={[{ position: "absolute", right: 0, bottom: 0 }, ring]} />
      {more > 0 ? (
        <View style={[{ position: "absolute", right: -6, bottom: -6, minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 4, backgroundColor: c.brand, alignItems: "center", justifyContent: "center" }, ring]}>
          <Text style={[font, { color: "#fff", fontSize: 12, fontWeight: "700" }]}>+{more}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Persone del post, autore e quando. `onDark` nel riquadro scuro della pagina del post.
 * Con `linkNames` (pagina del post, come nella webapp) nomi e foto aprono i profili; nella scheda del feed no:
 * toccarli apre il post.
 */
export function PostHeader({ post, onDark = false, linkNames = false }: { post: Post; onDark?: boolean; linkNames?: boolean }) {
  const c = useColors();
  const now = useNow();
  const openProfile = useOpenProfile();
  const sameUser = post.people.length === 1 && post.people[0]!.id === post.author.id;
  const ink = onDark ? "#fff" : c.ink;
  const name = (u: { id: string; displayName: string; verified?: boolean }, key?: string) =>
    linkNames ? (
      <Txt key={key} onPress={() => openProfile(u.id)} accessibilityRole="link" suppressHighlighting={false} style={{ fontWeight: "600", color: ink }}>
        <UserName user={u} onDark={onDark} />
      </Txt>
    ) : (
      <UserName key={key} user={u} onDark={onDark} />
    );
  const people = post.people.flatMap((u, i) => [i === 0 ? "" : i === post.people.length - 1 ? " e " : ", ", name(u, u.id)]);
  const avatars = <PeopleAvatars post={post} onDark={onDark} />;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {linkNames ? (
        <Pressable onPress={() => openProfile(post.people[0]!.id)} accessibilityRole="link" accessibilityLabel={`Profilo di ${post.people[0]!.displayName}`}>
          {avatars}
        </Pressable>
      ) : (
        avatars
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt style={{ fontWeight: "600", color: ink }}>{people}</Txt>
        <Txt style={{ fontSize: 14, color: onDark ? hero.muted : c.muted }}>
          {sameUser ? "su sé stesso" : <>da {name(post.author)}</>} · {timeAgo(post.createdAt, now)}
          {post.editedAt ? " · modificato" : null}
        </Txt>
      </View>
    </View>
  );
}

/** Misure delle foto già viste: ridisegnate occupano subito il loro spazio. */
const knownRatios = new Map<string, number>();

/** Foto e video tengono le loro proporzioni: larghi al massimo quanto la scheda, alti al massimo min(75% dello schermo, 640). */
function useMediaSize(url: string) {
  const { width, height } = useWindowDimensions();
  const [ratio, setRatio] = useState<number>(() => knownRatios.get(url) ?? 4 / 3);
  const maxW = width - 64;
  const maxH = Math.min(height * 0.75, 640);
  const h = Math.min(maxW / ratio, maxH);
  return {
    size: { width: h * ratio, height: h },
    remember: (w: number, hh: number) => {
      if (!w || !hh) return;
      knownRatios.set(url, w / hh);
      setRatio(w / hh);
    },
  };
}

function PostVideo({ url, style, onSize }: { url: string; style?: object; onSize?: (w: number, h: number) => void }) {
  const { size, remember } = useMediaSize(url);
  const box = useRef<ViewInstance>(null);
  // Dalla 0.13.4 il player esiste solo quando il video è vicino allo schermo (`near`): con tutti i video del feed
  // aperti insieme iPhone ne lasciava alcuni neri con il ▶ sbarrato. Lontano resta il riquadro con l'anteprima.
  const { onScreen, near } = useOnScreen(box);
  // fermato col tocco: non riparte da solo finché non esce dallo schermo e ci torna
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!onScreen) setPaused(false);
  }, [onScreen]);
  const learn = (w: number, h: number) => {
    remember(w, h);
    onSize?.(w, h);
  };
  return (
    <View ref={box} style={style ?? [size, { alignSelf: "center", marginTop: 12, borderRadius: 16, overflow: "hidden", backgroundColor: "#000" }]}>
      {near ? (
        <LoadedVideo url={url} playing={onScreen && !paused} paused={paused} onToggle={() => setPaused(onScreen && !paused)} onSize={learn} />
      ) : (
        <VideoPoster url={url} />
      )}
    </View>
  );
}

/** Il fotogramma d'anteprima (se c'è già), sopra il nero, finché il video non disegna il suo. */
function VideoPoster({ url }: { url: string }) {
  const thumb = cachedVideoThumb(url);
  return thumb ? <Image source={thumb} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="contain" /> : null;
}

/** Quante volte si riprova a caricare un video che non si apre (rete, troppi video insieme) prima di dirlo. */
const VIDEO_RETRIES = 2;

function LoadedVideo({
  url,
  playing,
  paused,
  onToggle,
  onSize,
}: {
  url: string;
  playing: boolean;
  paused: boolean;
  onToggle: () => void;
  onSize: (w: number, h: number) => void;
}) {
  const sound = useVideoSound();
  const player = useVideoPlayer(authSource(url), (p) => {
    p.loop = true;
    p.muted = true;
  });
  const [firstFrame, setFirstFrame] = useState(false);
  const [failed, setFailed] = useState(false);
  const retries = useRef(0);
  const measured = useRef(false);
  // Le misure della traccia (videoTrack.size) non tengono conto della rotazione: i video verticali dell'iPhone
  // risultano 1920×1080 e finivano in un riquadro orizzontale con le bande nere. Un fotogramma invece è già ruotato.
  const measure = () => {
    if (measured.current) return;
    measured.current = true;
    player
      .generateThumbnailsAsync([0], { maxWidth: 160 })
      .then(([frame]) => {
        if (!frame?.width || !frame.height) throw new Error("senza misure");
        onSize(frame.width, frame.height);
      })
      .catch(() => {
        const track = player.videoTrack;
        if (track) onSize(track.size.width, track.size.height);
      });
  };
  const reload = () => {
    setFailed(false);
    void player.replaceAsync(authSource(url)).catch(() => setFailed(true));
  };
  const retry = () => {
    retries.current = 0;
    reload();
  };
  useEffect(() => {
    const load = player.addListener("sourceLoad", measure);
    // Un video che non si apre (rete, troppi video aperti): si riprova da soli due volte, poi «Riprova».
    const status = player.addListener("statusChange", ({ status: st }) => {
      if (st === "readyToPlay") setFailed(false);
      if (st !== "error") return;
      if (retries.current < VIDEO_RETRIES) {
        retries.current++;
        setTimeout(reload, 800 * retries.current);
      } else setFailed(true);
    });
    return () => {
      load.remove();
      status.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);
  // Un video che dopo 12 s sullo schermo non ha ancora disegnato niente (fermo in «loading», o un formato che
  // iPhone non sa leggere) si ricarica, e dopo due tentativi mostra «Tocca per riprovare» invece del nero.
  useEffect(() => {
    if (!playing || failed || firstFrame) return;
    const timer = setTimeout(() => {
      if (retries.current < VIDEO_RETRIES) {
        retries.current++;
        reload();
      } else setFailed(true);
    }, 12_000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, playing, failed, firstFrame]);
  useEffect(() => {
    player.muted = !sound;
  }, [player, sound]);
  useEffect(() => {
    if (playing && !failed) player.play();
    else player.pause();
  }, [player, playing, failed]);

  return (
    <>
      {/* il tocco sul video lo ferma o lo fa ripartire (e non apre il post) */}
      <Pressable
        onPress={failed ? retry : onToggle}
        accessibilityRole="button"
        accessibilityLabel={failed ? "Video non caricato, tocca per riprovare" : playing ? "Video del post, tocca per metterlo in pausa" : "Video del post, tocca per riprodurlo"}
        style={{ flex: 1 }}
      >
        <VideoView
          player={player}
          // in errore iOS disegna il ▶ sbarrato: la vista si nasconde e resta il nostro «Tocca per riprovare»
          style={{ flex: 1, opacity: failed ? 0 : 1 }}
          contentFit="contain"
          nativeControls={false}
          allowsPictureInPicture={false}
          onFirstFrameRender={() => {
            setFirstFrame(true);
            measure();
          }}
          pointerEvents="none"
        />
        {!firstFrame || failed ? <VideoPoster url={url} /> : null}
        {failed ? (
          <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0, 0, 0, 0.55)" }}>
            <Text style={[font, { color: "#fff", fontSize: 15, fontWeight: "700" }]}>Video non caricato</Text>
            <Text style={[font, { color: "rgba(255, 255, 255, 0.8)", fontSize: 13, fontWeight: "600", marginTop: 4 }]}>Tocca per riprovare</Text>
          </View>
        ) : paused ? (
          <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(0, 0, 0, 0.5)", alignItems: "center", justifyContent: "center" }}>
              <PlayIcon size={26} color="#fff" />
            </View>
          </View>
        ) : null}
      </Pressable>
      {failed ? null : (
        <Pressable
          onPress={() => setVideoSound(!sound)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={sound ? "Togli l'audio" : "Metti l'audio"}
          style={{ position: "absolute", right: 10, bottom: 10, width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(0, 0, 0, 0.55)", alignItems: "center", justifyContent: "center" }}
        >
          {sound ? <VolumeIcon size={18} color="#fff" strokeWidth={2.4} /> : <VolumeOffIcon size={18} color="#fff" strokeWidth={2.4} />}
        </Pressable>
      )}
    </>
  );
}

function PostPhoto({ url }: { url: string }) {
  const c = useColors();
  const { size, remember } = useMediaSize(url);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="imagebutton" accessibilityLabel="Foto del post, apri a tutto schermo" style={{ alignSelf: "center", marginTop: 12 }}>
        <Image
          source={authSource(url)}
          onLoad={(e) => remember(e.source.width, e.source.height)}
          style={[size, { borderRadius: 16, backgroundColor: c.fill }]}
          contentFit="cover"
          transition={150}
        />
      </Pressable>
      {open ? <MediaViewer items={[{ url, label: "Foto del post" }]} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** Proporzioni del carosello: quelle del primo elemento, tra 4:5 (alto) e 1,91:1 (largo), come nella webapp. */
const clampRatio = (r: number) => Math.min(1.91, Math.max(0.8, r));

/**
 * Più foto o video (dalla 0.13.0, come MediaCarousel della webapp 2.18.0): si scorrono col dito una alla volta,
 * «2/4» in alto a destra e i pallini sotto. Tutti i riquadri hanno le proporzioni del primo; le foto lo riempiono,
 * i video stanno interi su nero. Toccare una foto la apre a tutto schermo, dove si passa alle altre.
 */
function MediaCarousel({ media }: { media: PostMediaItem[] }) {
  const c = useColors();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const width = screenW - 64;
  const [ratio, setRatio] = useState(() => clampRatio(knownRatios.get(media[0]!.url) ?? 1));
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const list = useRef<ScrollViewInstance>(null);
  const height = Math.min(width / ratio, Math.min(screenH * 0.75, 640));
  const photos = media.map((m, i) => ({ ...m, i })).filter((m) => m.type === "image");
  const learnFirst = (w: number, h: number) => {
    if (!w || !h) return;
    knownRatios.set(media[0]!.url, w / h);
    setRatio(clampRatio(w / h));
  };

  return (
    // i trascinamenti di lato sono del carosello: il tocco non apre il post
    <View style={{ marginTop: 12 }} onStartShouldSetResponder={() => true} accessibilityLabel={`${media.length} foto e video`}>
      <View style={{ width, height, borderRadius: 16, overflow: "hidden", backgroundColor: c.fill, alignSelf: "center" }}>
        <ScrollView
          ref={list}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => setIndex(Math.max(0, Math.min(media.length - 1, Math.round(e.nativeEvent.contentOffset.x / width))))}
        >
          {media.map((m, i) =>
            m.type === "video" ? (
              <PostVideo key={m.url} url={m.url} style={{ width, height, backgroundColor: "#000" }} onSize={i === 0 ? learnFirst : undefined} />
            ) : (
              <Pressable key={m.url} onPress={() => setOpen(i)} accessibilityRole="imagebutton" accessibilityLabel={`Foto ${i + 1} di ${media.length}, apri a tutto schermo`}>
                <Image
                  source={authSource(m.url)}
                  onLoad={i === 0 ? (e) => learnFirst(e.source.width, e.source.height) : undefined}
                  style={{ width, height }}
                  contentFit="cover"
                  transition={150}
                />
              </Pressable>
            ),
          )}
        </ScrollView>
        <View pointerEvents="none" style={{ position: "absolute", top: 10, right: 10, borderRadius: 999, backgroundColor: "rgba(0, 0, 0, 0.55)", paddingHorizontal: 10, paddingVertical: 2 }}>
          <Text style={[font, { fontSize: 12, fontWeight: "600", color: "#fff", fontVariant: ["tabular-nums"] }]}>
            {index + 1}/{media.length}
          </Text>
        </View>
      </View>
      <View style={{ marginTop: 8, flexDirection: "row", justifyContent: "center", gap: 6 }}>
        {media.map((m, i) => (
          <View key={m.url} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: i === index ? c.brand : c.fillStrong }} />
        ))}
      </View>
      {open !== null ? (
        <MediaViewer
          items={photos.map((p) => ({ url: p.url, label: `Foto ${p.i + 1} di ${media.length}` }))}
          index={Math.max(0, photos.findIndex((p) => p.i === open))}
          onIndexChange={(k) => {
            const i = photos[k]?.i;
            if (i !== undefined) list.current?.scrollTo({ x: i * width, animated: false });
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </View>
  );
}

/** Foto (si apre a tutto schermo), video (con i controlli del sistema) o, se sono più di uno, il carosello. */
export function PostMedia({ post }: { post: Post }) {
  const media = postMediaList(post);
  if (media.length === 0) return null;
  if (media.length > 1) return <MediaCarousel media={media} />;
  const one = media[0]!;
  return one.type === "video" ? <PostVideo url={one.url} /> : <PostPhoto url={one.url} />;
}

/** L'aura che il post ha portato finora. */
export function AuraSummary({ post }: { post: Post }) {
  const c = useColors();
  const total = BigInt(post.auraTotal);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", columnGap: 16, rowGap: 4 }}>
      <View>
        <Txt style={{ fontSize: 14, color: c.muted }}>{total >= 0n ? "Aura guadagnata" : "Aura persa"}</Txt>
        <AuraNumber value={post.auraTotal} style={{ fontSize: 28, lineHeight: 35, letterSpacing: -0.7 }} />
      </View>
      <Txt style={{ fontSize: 14, color: c.muted, fontVariant: ["tabular-nums"] }}>
        {post.giversCount === 0
          ? post.seasonClosed
            ? "nessuno · stagione finita"
            : "ancora da nessuno"
          : `da ${post.giversCount} ${post.giversCount === 1 ? "amico" : "amici"}${post.seasonClosed ? " · stagione finita" : ""}`}
      </Txt>
    </View>
  );
}

/** Chi riceve la tua aura: «Marco», «Marco e Anna» o «tutti e 3». */
function recipientsLabel(post: Post) {
  const recipients = post.people.filter((u) => post.recipientIds.includes(u.id));
  return recipients.length > 2 && recipients.length === post.people.length ? `tutti e ${recipients.length}` : joinNames(recipients.map((u) => firstName(u.displayName)));
}

/** La tua aura sul post (con Cambia / Togli) oppure il modulo per darla, come GiveArea della webapp. */
export function GiveArea({ post, primary = false }: { post: Post; primary?: boolean }) {
  const c = useColors();
  const me = useCurrentUser();
  const [editing, setEditing] = useState(false);
  const give = useGiveAura(post.id);
  if (post.status !== "open") return null;
  // post di una stagione finita (dall'app 0.23.0): si vede, ma l'aura è già nei risultati della stagione
  if (post.seasonClosed) {
    return <Txt style={{ fontSize: 14, color: c.muted }}>🏁 Post di una stagione finita: quest'aura è nei risultati della stagione e non si può più cambiare.</Txt>;
  }
  // archiviato (dalla 0.14.0) o in attesa del sì sulle foto (dalla 0.19.0): nessuno può dare aura, lo dice il riquadro
  if (post.hidden || post.awaiting) return null;
  if (!post.canGive) {
    const text = post.people.some((u) => u.id === me.id)
      ? post.people.length > 1
        ? "Ci sei anche tu: l'aura la danno gli amici di chi è nel post."
        : "È su di te: l'aura te la danno i tuoi amici."
      : `Possono dare aura gli amici di ${joinNames(post.people.map((u) => firstName(u.displayName)))}.`;
    return <Txt style={{ color: c.muted }}>{text}</Txt>;
  }
  if (post.myAura !== null && !editing) {
    const remove = () =>
      give.mutate(null, { onError: (e) => Alert.alert("Non è stato possibile togliere l'aura", e.message) });
    return (
      <View style={{ minHeight: 48, borderRadius: 16, backgroundColor: c.fill, paddingLeft: 16, paddingRight: 8, flexDirection: "row", alignItems: "center" }}>
        <Txt style={{ flex: 1, color: c.muted }}>
          La tua aura: <AuraNumber value={post.myAura} style={{ fontSize: 16 }} />
        </Txt>
        <Pressable onPress={() => setEditing(true)} accessibilityRole="button" hitSlop={4} style={{ minHeight: 44, paddingHorizontal: 8, justifyContent: "center" }}>
          <Txt style={{ fontSize: 15, fontWeight: "600", color: c.brandInk }}>Cambia</Txt>
        </Pressable>
        <Pressable
          onPress={remove}
          disabled={give.isPending}
          accessibilityRole="button"
          accessibilityState={{ disabled: give.isPending }}
          hitSlop={4}
          style={{ minHeight: 44, paddingHorizontal: 8, justifyContent: "center", opacity: give.isPending ? 0.5 : 1 }}
        >
          <Txt style={{ fontSize: 15, fontWeight: "600", color: c.badInk }}>Togli</Txt>
        </Pressable>
      </View>
    );
  }
  // Nel feed il modulo si apre solo a richiesta (nella pagina del post sarà già aperto).
  if (!primary && !editing) {
    return <Button variant="dark" title={`Dai aura a ${recipientsLabel(post)}`} icon={<SparkIcon size={20} color={c.canvas} />} onPress={() => setEditing(true)} />;
  }
  return (
    <GiveForm
      post={post}
      primary={primary}
      onDone={() => setEditing(false)}
      onCancel={post.myAura !== null || !primary ? () => setEditing(false) : undefined}
    />
  );
}

function GiveForm({ post, primary, onDone, onCancel }: { post: Post; primary: boolean; onDone: () => void; onCancel?: () => void }) {
  const c = useColors();
  const give = useGiveAura(post.id);
  const [parsed, setParsed] = useState<VoteParse>(() => (post.myAura ? { ok: true, value: post.myAura } : { ok: false, error: null }));
  const submit = () => {
    if (parsed.ok) give.mutate(parsed.value, { onSuccess: onDone });
  };
  return (
    // i tocchi sul modulo (anche tra un pulsante e l'altro) non aprono il post
    <View style={{ gap: 12 }} onStartShouldSetResponder={() => true}>
      <AuraPicker initial={post.myAura} onChange={setParsed} />
      {post.people.length > 1 ? (
        <Txt style={{ fontSize: 14, color: c.muted }}>
          {post.recipientIds.length === post.people.length
            ? "La tua aura va a ciascuna persona del post."
            : `La tua aura va solo a chi è tuo amico: ${recipientsLabel(post)}.`}
        </Txt>
      ) : null}
      {give.error ? <ErrorBox message={give.error.message} /> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {onCancel ? <Button variant="secondary" title="Annulla" onPress={onCancel} style={{ flex: 1 }} /> : null}
        {/* «Conferma» sia per dare sia per togliere: «Dai aura» o «Togli aura» è già scritto sopra */}
        <Button variant={primary ? "primary" : "dark"} title="Conferma" onPress={submit} disabled={!parsed.ok} loading={give.isPending} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

/**
 * Le cinque reazioni con i numeri, poi quelle con un'emoji a scelta già messe da qualcuno e il pulsante che apre
 * il pannello delle emoji (dalla 0.17.0). Un tocco accende o spegne la tua (ReactionBar della webapp).
 */
export function ReactionBar({ post, wrap = false }: { post: Post; wrap?: boolean }) {
  const c = useColors();
  const toggle = useToggleReaction(post);
  const [picking, setPicking] = useState(false);
  const counts = new Map(post.reactions.map((r) => [r.emoji, r]));
  const fixed = new Set<string>(REACTIONS);
  const shown = [...REACTIONS, ...post.reactions.map((r) => r.emoji).filter((e) => !fixed.has(e))];
  const mine = new Set(post.reactions.filter((r) => r.mine).map((r) => r.emoji));

  function react(emoji: string) {
    if (!mine.has(emoji) && mine.size >= REACTIONS_PER_USER_MAX) {
      showToast({ message: `Al massimo ${REACTIONS_PER_USER_MAX} reazioni diverse per post.` });
      return;
    }
    toggle.mutate(emoji);
  }

  // le reazioni (con l'anello dentro il bottone, perché i bordi non lo taglino)
  const chips = shown.map((emoji) => {
    const r = counts.get(emoji);
    return (
      <Pressable
        key={emoji}
        onPress={() => react(emoji)}
        accessibilityRole="button"
        accessibilityState={{ selected: !!r?.mine }}
        accessibilityLabel={`Reazione ${emoji}${r ? `, ${r.count}` : ""}`}
        style={({ pressed }) => ({
          height: 44,
          minWidth: 44,
          borderRadius: 22,
          paddingHorizontal: r ? 12 : 8,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
          backgroundColor: r?.mine ? c.brandSoft : r ? c.inkSoft : "transparent",
          // l'anello sta dentro il bottone (bordo), così i bordi della ScrollView non lo tagliano mai
          borderWidth: 2,
          borderColor: r?.mine ? c.brand : "transparent",
          transform: [{ scale: pressed ? 0.9 : 1 }],
        })}
      >
        <Text style={{ fontSize: 18 }}>{emoji}</Text>
        {r ? <Txt style={{ fontSize: 14, fontWeight: "600", fontVariant: ["tabular-nums"], color: r.mine ? c.brandInk : c.ink }}>{r.count}</Txt> : null}
      </Pressable>
    );
  });

  return (
    <View accessibilityRole="toolbar" accessibilityLabel="Reazioni" style={{ flexDirection: "row", flexWrap: wrap ? "wrap" : "nowrap", alignItems: "center", gap: 4, flexShrink: 1, minWidth: 0 }}>
      {/* nel feed le reazioni scorrono e il «+» resta fermo dopo la lineetta; nella pagina del post vanno a capo */}
      {wrap ? (
        chips
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {chips}
        </ScrollView>
      )}
      {wrap ? null : <View style={{ width: 1, height: 24, backgroundColor: c.line }} />}
      <Pressable
        onPress={() => setPicking(true)}
        accessibilityRole="button"
        accessibilityLabel="Reagisci con un'altra emoji"
        style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: c.inkSoft, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.9 : 1 }] })}
      >
        <SmilePlusIcon size={22} color={c.muted} />
      </Pressable>
      <EmojiPicker
        visible={picking}
        selected={mine}
        onClose={() => setPicking(false)}
        onPick={(emoji) => {
          setPicking(false);
          // dal pannello si aggiunge soltanto: una reazione già tua resta
          if (!mine.has(emoji)) react(emoji);
        }}
      />
    </View>
  );
}

/** Reazioni e, a destra, i commenti (un tocco apre il post già sui commenti, dalla 0.13.4). */
function ReactionsRow({ post }: { post: Post }) {
  const c = useColors();
  return (
    <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.line, flexDirection: "row", alignItems: "center" }}>
      <ReactionBar post={post} />
      <Pressable
        onPress={() => router.push(`/p/${post.id}?commenti=1`)}
        accessibilityRole="button"
        accessibilityLabel={post.commentCount > 0 ? `${post.commentCount} commenti` : "Commenti"}
        style={({ pressed }) => ({ marginLeft: "auto", minHeight: 44, minWidth: 44, borderRadius: 22, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, transform: [{ scale: pressed ? 0.9 : 1 }] })}
      >
        <CommentIcon size={20} color={c.brandInk} />
        {post.commentCount > 0 ? <Txt style={{ fontSize: 15, fontWeight: "600", color: c.brandInk }}>{post.commentCount}</Txt> : null}
      </Pressable>
    </View>
  );
}

/** `highlight`: l'anello viola attorno al post raggiunto da una notifica (come nella webapp). */
export function PostCard({ post, highlight = false }: { post: Post; highlight?: boolean }) {
  const c = useColors();
  const canStillGive = post.canGive && post.myAura === null;
  return (
    <Pressable
      onPress={() => router.push(`/p/${post.id}`)}
      accessibilityHint="Apre il post"
      style={({ pressed }) => ({ borderRadius: 24, backgroundColor: c.card, padding: 16, opacity: pressed ? 0.96 : 1, boxShadow: highlight ? `0 0 0 3px ${c.brand}` : undefined })}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <PostHeader post={post} />
        </View>
        {canStillGive ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: c.warnSoft, paddingHorizontal: 10, paddingVertical: 4 }}>
            <SparkIcon size={16} color={c.warnInk} />
            <Txt style={{ fontSize: 14, fontWeight: "600", color: c.warnInk }}>Dai aura</Txt>
          </View>
        ) : null}
      </View>

      {/* Dalla 2.9.0 un post può avere solo la foto o il video. */}
      {post.body ? (
        <Txt numberOfLines={6} style={{ marginTop: 12, lineHeight: 26 }}>
          {post.body}
        </Txt>
      ) : null}
      <PostMedia post={post} />

      <View style={{ marginTop: 16, gap: 12 }}>
        {post.awaiting ? (
          <MediaConsentBox post={post} />
        ) : (
          <>
            <AuraSummary post={post} />
            <GiveArea post={post} />
          </>
        )}
      </View>

      <ReactionsRow post={post} />
    </Pressable>
  );
}

