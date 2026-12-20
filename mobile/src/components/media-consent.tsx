import { joinNames } from "@shared/people";
import type { Post, PostMediaItem } from "@shared/types";
import { Image } from "expo-image";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { useCurrentUser } from "@/lib/auth";
import { useMediaConsent, useRemoveMedia } from "@common/posts";
import { postMediaList } from "@/lib/media";
import { cachedVideoThumb } from "@/lib/video-thumbs";
import { useColors } from "@/theme/colors";
import { CheckIcon, TrashIcon, VideoIcon } from "./icons";
import { showToast } from "./toast";
import { authSource, Button, ErrorBox, Txt } from "./ui";

const firstName = (name: string) => name.split(" ")[0]!;
const DAYS = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];

/** «martedì 15»: scritto a mano, Intl non c'è su tutti i motori JavaScript dei telefoni. */
function deadline(ts: number) {
  const d = new Date(ts);
  return `${DAYS[d.getDay()]} ${d.getDate()}`;
}

/** «3 foto», o «3 elementi» se ci sono video */
function mediaCount(media: PostMediaItem[], n: number) {
  if (!media.some((m) => m.type === "video")) return `${n} foto`;
  return n === 1 ? "1 elemento" : `${n} elementi`;
}

function toggled(set: ReadonlySet<number>, i: number) {
  const next = new Set(set);
  if (next.has(i)) next.delete(i);
  else next.add(i);
  return next;
}

/**
 * Miniature di un carosello da scegliere una per una (dalla 0.19.0, come MediaPicker della webapp 2.23.0). Con
 * mode "keep" le scelte restano (spunta) e le altre si spengono; con "remove" quelle scelte vanno via (cestino).
 */
function MediaPicker({
  media,
  selected,
  onToggle,
  mode,
  disabled,
}: {
  media: PostMediaItem[];
  selected: ReadonlySet<number>;
  onToggle: (i: number) => void;
  mode: "keep" | "remove";
  disabled?: boolean;
}) {
  const c = useColors();
  const accent = mode === "keep" ? c.brand : c.bad;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {media.map((m, i) => {
        const on = selected.has(i);
        const dim = mode === "keep" && !on;
        const what = m.type === "video" ? "Video" : "Foto";
        const state = mode === "keep" ? (on ? ", si pubblica" : ", non si pubblica") : on ? ", da togliere" : "";
        const thumb = m.type === "video" ? cachedVideoThumb(m.url) : authSource(m.url);
        return (
          <Pressable
            key={m.url}
            disabled={disabled}
            onPress={() => onToggle(i)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled }}
            accessibilityLabel={`${what} ${i + 1}${state}`}
            style={({ pressed }) => ({
              width: "31%",
              aspectRatio: 1,
              borderRadius: 12,
              overflow: "hidden",
              backgroundColor: m.type === "video" ? "#000" : c.fill,
              borderWidth: 2,
              borderColor: on ? accent : "transparent",
              transform: [{ scale: pressed ? 0.95 : 1 }],
            })}
          >
            {thumb ? <Image source={thumb} style={{ flex: 1, opacity: dim ? 0.3 : 1 }} contentFit="cover" transition={150} /> : null}
            {m.type === "video" ? (
              <View style={{ position: "absolute", left: 6, bottom: 6 }}>
                <VideoIcon size={16} color="#fff" />
              </View>
            ) : null}
            <View style={{ position: "absolute", left: 6, top: 6, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 6 }}>
              <Txt style={{ color: "#fff", fontSize: 12, fontWeight: "600" }}>{i + 1}</Txt>
            </View>
            <View
              style={{
                position: "absolute",
                right: 6,
                top: 6,
                width: 24,
                height: 24,
                borderRadius: 12,
                borderWidth: 2,
                borderColor: "#fff",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: on ? accent : "rgba(0,0,0,0.3)",
              }}
            >
              {on ? mode === "keep" ? <CheckIcon size={14} color="#fff" strokeWidth={3} /> : <TrashIcon size={14} color="#fff" strokeWidth={2.5} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Post in attesa del sì su foto e video (dalla 0.19.0, come MediaConsentBox della webapp 2.23.0). A chi deve
 * decidere: Approva / Rifiuta; in un carosello sceglie quali foto tenere (tutte, nessuna o solo alcune).
 * All'autore e agli altri: chi manca e cosa succede se non risponde.
 */
export function MediaConsentBox({ post }: { post: Post }) {
  const c = useColors();
  const me = useCurrentUser();
  const consent = useMediaConsent();
  const media = postMediaList(post);
  const [keep, setKeep] = useState<ReadonlySet<number>>(() => new Set(media.map((_, i) => i)));
  const a = post.awaiting;
  if (!a) return null;
  const isAuthor = post.author.id === me.id;
  const waitingFor = joinNames(a.pending.filter((u) => u.id !== me.id).map((u) => firstName(u.displayName)));
  const carousel = media.length > 1;
  const all = keep.size === media.length;

  const decide = (approve: boolean) => {
    const some = approve && carousel && !all;
    consent.mutate(
      { postId: post.id, approve, keep: some ? [...keep].sort((x, y) => x - y) : undefined },
      {
        onSuccess: (p) =>
          showToast({
            message: p.awaiting
              ? approve
                ? "Fatto: il post esce quando decidono anche gli altri."
                : "Fatto: il post uscirà senza foto né video."
              : !approve
                ? "Fatto: il post è uscito solo con il testo."
                : some
                  ? "Fatto: il post è uscito con le foto che hai scelto."
                  : "Fatto: il post è uscito con le foto.",
          }),
      },
    );
  };

  const approveLabel = !carousel ? "Approva" : all ? "Approva tutte" : keep.size === 0 ? "Scegline una" : `Approva ${keep.size}`;
  const summary = all
    ? `Escono tutte (${mediaCount(media, media.length)}).`
    : keep.size === 0
      ? "Nessuna scelta: per farlo uscire senza foto tocca «Rifiuta tutte»."
      : `Escono ${mediaCount(media, keep.size)} su ${media.length}.`;

  return (
    <View accessibilityRole="summary" style={{ borderRadius: 16, backgroundColor: c.warnSoft, padding: 16 }}>
      {a.mine === "pending" ? (
        <>
          <Txt style={{ fontWeight: "600", color: c.warnInk }}>📸 Approvi foto e video?</Txt>
          <Txt style={{ marginTop: 4, color: c.warnInk }}>
            {firstName(post.author.displayName)} vuole pubblicare questo post su di te.{" "}
            {carousel ? "Tocca le foto che non vuoi far vedere: escono solo quelle con la spunta." : "Se rifiuti, esce solo con il testo."} Senza risposta entro{" "}
            {deadline(a.expiresAt)} esce senza foto.
          </Txt>
          {carousel ? (
            <View style={{ marginTop: 12 }}>
              <MediaPicker media={media} selected={keep} onToggle={(i) => setKeep((s) => toggled(s, i))} mode="keep" disabled={consent.isPending} />
              <Txt style={{ marginTop: 8, fontSize: 14, color: c.warnInk }}>{summary}</Txt>
            </View>
          ) : null}
          {consent.error ? (
            <View style={{ marginTop: 12 }}>
              <ErrorBox message={consent.error.message} />
            </View>
          ) : null}
          <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
            <Button
              style={{ flex: 1 }}
              variant="secondary"
              title={carousel ? "Rifiuta tutte" : "Rifiuta"}
              disabled={consent.isPending}
              loading={consent.isPending && consent.variables?.approve === false}
              onPress={() => decide(false)}
            />
            <Button
              style={{ flex: 1 }}
              title={approveLabel}
              disabled={consent.isPending || keep.size === 0}
              loading={consent.isPending && consent.variables?.approve === true}
              onPress={() => decide(true)}
            />
          </View>
        </>
      ) : (
        <>
          <Txt style={{ fontWeight: "600", color: c.warnInk }}>⏳ In attesa{waitingFor ? ` di ${waitingFor}` : ""}</Txt>
          <Txt style={{ marginTop: 4, color: c.warnInk }}>
            {isAuthor ? "Il post esce quando chi è nella foto dice sì." : "Il post esce quando decidono tutti."} Per ora lo vedete solo voi e nessuno può dare aura.
            Se qualcuno rifiuta, o non risponde entro {deadline(a.expiresAt)}, esce senza foto né video.
            {carousel ? " Escono solo le foto che tengono tutti." : ""}
          </Txt>
          {a.mine === "approved" && a.mineKept ? (
            <Txt style={{ marginTop: 8, fontSize: 14, fontWeight: "600", color: c.warnInk }}>
              Hai tenuto {a.mineKept.length === 1 ? "la foto" : "le foto"} {a.mineKept.map((i) => i + 1).join(", ")} su {media.length}.
            </Txt>
          ) : null}
        </>
      )}
    </View>
  );
}

/**
 * «Togli foto e video» da un post già uscito (dalla 0.19.0). Con una sola foto chiede conferma e la toglie; in
 * un carosello apre le miniature per scegliere quali togliere (tutte, o solo alcune).
 */
export function RemoveMediaBox({ post, style }: { post: Post; style?: object }) {
  const c = useColors();
  const me = useCurrentUser();
  const remove = useRemoveMedia();
  const media = postMediaList(post);
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const carousel = media.length > 1;
  const mine = post.author.id === me.id;
  const close = () => {
    setPicking(false);
    setChosen(new Set());
  };

  const run = (positions?: number[]) => {
    const n = positions?.length ?? media.length;
    const what = n === media.length ? (mine ? "" : "Vanno via tutti, per tutti. ") : n === 1 ? "Va via 1 foto. " : `Vanno via ${n} foto. `;
    Alert.alert(n === media.length ? "Togliere foto e video?" : "Togliere le foto scelte?", `${what}Il post, i commenti e l'aura restano. Non si può annullare.`, [
      { text: "Annulla", style: "cancel" },
      {
        text: "Togli",
        style: "destructive",
        onPress: () =>
          remove.mutate(
            { postId: post.id, remove: positions },
            {
              onSuccess: () => {
                close();
                showToast({ message: positions && positions.length < media.length ? "Foto tolte dal post." : "Foto e video tolti dal post." });
              },
            },
          ),
      },
    ]);
  };

  return (
    <View style={style}>
      {remove.error ? (
        <View style={{ marginBottom: 8 }}>
          <ErrorBox message={remove.error.message} />
        </View>
      ) : null}
      {picking ? (
        <View style={{ borderRadius: 16, backgroundColor: c.fill, padding: 16 }}>
          <Txt style={{ fontWeight: "600" }}>Quali vuoi togliere?</Txt>
          <Txt style={{ marginTop: 4, color: c.muted }}>Tocca le foto da togliere. Il post, i commenti e l&apos;aura restano.</Txt>
          <View style={{ marginTop: 12 }}>
            <MediaPicker media={media} selected={chosen} onToggle={(i) => setChosen((s) => toggled(s, i))} mode="remove" disabled={remove.isPending} />
          </View>
          <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
            <Button style={{ flex: 1 }} variant="secondary" title="Annulla" disabled={remove.isPending} onPress={close} />
            <Button
              style={{ flex: 1 }}
              variant="danger"
              title={chosen.size === 0 ? "Scegline una" : chosen.size === media.length ? "Togli tutte" : `Togli ${chosen.size}`}
              disabled={chosen.size === 0}
              loading={remove.isPending}
              onPress={() => run(chosen.size === media.length ? undefined : [...chosen].sort((x, y) => x - y))}
            />
          </View>
        </View>
      ) : (
        <Button
          variant="secondary"
          title="Togli foto e video"
          icon={<TrashIcon size={20} color={c.ink} />}
          loading={remove.isPending}
          onPress={() => (carousel ? setPicking(true) : run())}
        />
      )}
    </View>
  );
}
