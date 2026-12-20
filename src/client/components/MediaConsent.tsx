import { useState } from "react";
import { joinNames } from "../../shared/people";
import type { Post, PostMediaItem } from "../../shared/types";
import { useMediaConsent, useRemoveMedia } from "../../common/posts";
import { useCurrentUser } from "../lib/currentUser";
import { useToast } from "../lib/toast";
import { CheckIcon, TrashIcon, VideoIcon } from "./icons";
import { postMediaList } from "./PostMedia";
import { Button, ErrorBox, cx } from "./ui";

const firstName = (name: string) => name.split(" ")[0]!;

/** «entro martedì 15» */
function deadline(ts: number) {
  return new Date(ts).toLocaleDateString("it-IT", { weekday: "long", day: "numeric" });
}

/** «3 foto», o «3 elementi» se ci sono video */
function mediaCount(media: PostMediaItem[], n: number) {
  if (!media.some((m) => m.type === "video")) return `${n} foto`;
  return n === 1 ? "1 elemento" : `${n} elementi`;
}

/**
 * Miniature di un carosello da scegliere una per una (dalla 2.23.0). Con mode "keep" le scelte sono quelle che
 * restano (spunta) e le altre si spengono; con "remove" quelle scelte vanno via (cestino).
 */
export function MediaPicker({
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
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label={mode === "keep" ? "Foto da pubblicare" : "Foto da togliere"}>
      {media.map((m, i) => {
        const on = selected.has(i);
        const dim = mode === "keep" && !on;
        const what = m.type === "video" ? "Video" : "Foto";
        const state = mode === "keep" ? (on ? ", si pubblica" : ", non si pubblica") : on ? ", da togliere" : "";
        return (
          <button
            key={m.url}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            aria-label={`${what} ${i + 1}${state}`}
            onClick={() => onToggle(i)}
            className={cx(
              "relative aspect-square overflow-hidden rounded-xl bg-black/10 transition-transform duration-200 active:scale-95",
              on && (mode === "keep" ? "ring-2 ring-brand" : "ring-2 ring-bad"),
            )}
          >
            {m.type === "video" ? (
              <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" className={cx("size-full object-cover", dim && "opacity-35 grayscale")} />
            ) : (
              <img src={m.url} alt="" loading="lazy" className={cx("size-full object-cover", dim && "opacity-35 grayscale")} />
            )}
            {m.type === "video" && <VideoIcon className="absolute bottom-1.5 left-1.5 size-4 text-white drop-shadow" aria-hidden />}
            <span className="absolute left-1.5 top-1.5 rounded-full bg-black/55 px-1.5 text-xs font-semibold text-white">{i + 1}</span>
            <span
              aria-hidden
              className={cx(
                "absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full border-2 border-white text-white shadow",
                on ? (mode === "keep" ? "bg-brand" : "bg-bad") : "bg-black/30",
              )}
            >
              {on && (mode === "keep" ? <CheckIcon className="size-3.5" strokeWidth={3} /> : <TrashIcon className="size-3.5" strokeWidth={2.5} />)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Post in attesa del sì su foto e video (dalla 2.23.0). A chi deve decidere: Approva / Rifiuta; in un carosello
 * sceglie quali foto tenere (tutte, nessuna o solo alcune). All'autore e agli altri: chi manca e cosa succede se
 * non risponde. Lo vedono solo l'autore e le persone del post.
 */
export function MediaConsentBox({ post, className }: { post: Post; className?: string }) {
  const me = useCurrentUser();
  const consent = useMediaConsent();
  const toast = useToast();
  const media = postMediaList(post);
  const [keep, setKeep] = useState<ReadonlySet<number>>(() => new Set(media.map((_, i) => i)));
  const a = post.awaiting;
  if (!a) return null;
  const isAuthor = post.author.id === me.id;
  const others = a.pending.filter((u) => u.id !== me.id);
  const waitingFor = joinNames(others.map((u) => firstName(u.displayName)));
  const carousel = media.length > 1;
  const all = keep.size === media.length;

  const toggle = (i: number) =>
    setKeep((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const decide = (approve: boolean) => {
    const some = approve && carousel && !all;
    consent.mutate(
      { postId: post.id, approve, keep: some ? [...keep].sort((x, y) => x - y) : undefined },
      {
        onSuccess: (p) =>
          toast({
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
    <div role="status" className={cx("rounded-2xl bg-warn-soft p-4 text-warn-ink", className)}>
      {a.mine === "pending" ? (
        <>
          <p className="font-semibold">📸 Approvi foto e video?</p>
          <p className="mt-1 text-base">
            {firstName(post.author.displayName)} vuole pubblicare questo post su di te.{" "}
            {carousel ? "Tocca le foto che non vuoi far vedere: escono solo quelle con la spunta." : "Se rifiuti, esce solo con il testo."} Senza risposta entro{" "}
            {deadline(a.expiresAt)} esce senza foto.
          </p>
          {carousel && (
            <div className="mt-3">
              <MediaPicker media={media} selected={keep} onToggle={toggle} mode="keep" disabled={consent.isPending} />
              <p className="mt-2 text-sm">{summary}</p>
            </div>
          )}
          {consent.error && (
            <div className="mt-3">
              <ErrorBox error={consent.error} />
            </div>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={consent.isPending} loading={consent.isPending && consent.variables?.approve === false} onClick={() => decide(false)}>
              {carousel ? "Rifiuta tutte" : "Rifiuta"}
            </Button>
            <Button disabled={consent.isPending || keep.size === 0} loading={consent.isPending && consent.variables?.approve === true} onClick={() => decide(true)}>
              {approveLabel}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="font-semibold">⏳ In attesa{waitingFor ? ` di ${waitingFor}` : ""}</p>
          <p className="mt-1 text-base">
            {isAuthor ? "Il post esce quando chi è nella foto dice sì." : "Il post esce quando decidono tutti."} Per ora lo vedete solo voi e nessuno può dare aura. Se
            qualcuno rifiuta, o non risponde entro {deadline(a.expiresAt)}, esce senza foto né video.
            {carousel && " Escono solo le foto che tengono tutti."}
          </p>
          {a.mine === "approved" && a.mineKept && (
            <p className="mt-2 text-sm font-semibold">
              Hai tenuto {a.mineKept.length === 1 ? "la foto" : "le foto"} {a.mineKept.map((i) => i + 1).join(", ")} su {media.length}.
            </p>
          )}
        </>
      )}
    </div>
  );
}

/**
 * «Togli foto e video» da un post già uscito (dalla 2.23.0). Con una sola foto chiede conferma e la toglie; in un
 * carosello apre le miniature per scegliere quali togliere (tutte, o solo alcune).
 */
export function RemoveMediaButton({ post, confirmText }: { post: Post; confirmText: string }) {
  const remove = useRemoveMedia();
  const toast = useToast();
  const media = postMediaList(post);
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const carousel = media.length > 1;
  const close = () => {
    setPicking(false);
    setChosen(new Set());
  };

  const run = (positions?: number[]) => {
    const n = positions?.length ?? media.length;
    if (!confirm(confirmText.replace("{n}", n === media.length ? "Vanno via tutte" : n === 1 ? "Va via 1 foto" : `Vanno via ${n} foto`))) return;
    remove.mutate(
      { postId: post.id, remove: positions },
      {
        onSuccess: () => {
          close();
          toast({ message: positions && positions.length < media.length ? "Foto tolte dal post." : "Foto e video tolti dal post." });
        },
      },
    );
  };

  const toggle = (i: number) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <div className="mb-2">
      {remove.error && (
        <div className="mb-2">
          <ErrorBox error={remove.error} />
        </div>
      )}
      {picking ? (
        <div className="glass rounded-2xl p-4">
          <p className="font-semibold text-ink">Quali vuoi togliere?</p>
          <p className="mt-1 text-base text-muted">Tocca le foto da togliere. Il post, i commenti e l'aura restano.</p>
          <div className="mt-3">
            <MediaPicker media={media} selected={chosen} onToggle={toggle} mode="remove" disabled={remove.isPending} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={remove.isPending} onClick={close}>
              Annulla
            </Button>
            <Button
              variant="danger"
              disabled={chosen.size === 0}
              loading={remove.isPending}
              onClick={() => run(chosen.size === media.length ? undefined : [...chosen].sort((x, y) => x - y))}
            >
              {chosen.size === 0 ? "Scegline una" : chosen.size === media.length ? "Togli tutte" : `Togli ${chosen.size}`}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" className="w-full" loading={remove.isPending} onClick={() => (carousel ? setPicking(true) : run())}>
          <TrashIcon className="size-5" />
          Togli foto e video
        </Button>
      )}
    </div>
  );
}
