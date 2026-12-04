import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { joinNames } from "../../shared/people";
import { LIMITS } from "../../shared/schemas";
import type { UserPublic } from "../../shared/types";
import { useFriends } from "../api/friends";
import { useCreatePost } from "../api/posts";
import { MAX_VIDEO_MB, useUploadPostMedia, type UploadedMedia } from "../api/uploads";
import { Avatar } from "../components/Avatar";
import { CameraIcon, CheckIcon, CloseIcon, ImageIcon, SearchIcon, StarIcon, VideoIcon } from "../components/icons";
import { EmptyState, ErrorBox, Page, Spinner, TopBar, cx, inputClass, noAutofill } from "../components/ui";
import { AuraPicker, type VoteParse } from "../components/AuraPicker";
import { useCurrentUser } from "../lib/currentUser";
import { useToast } from "../lib/toast";

/**
 * Su Android un solo campo con «image/*» e tipi video precisi apre Google Foto (o il selettore
 * di documenti) invece di offrire fotocamera e galleria. Lì mostriamo tre pulsanti espliciti:
 * «capture» apre direttamente la fotocamera o la videocamera, «Galleria» il selettore di foto e video.
 * Su iPhone e computer il campo unico funziona già (iOS offre fotocamera e libreria nel suo menu).
 * In alto le foto grandi degli amici (anche più di una) con l'aura sotto; poi una scheda unica, nello stile
 * del tutorial, con la riga della foto o del video e sotto il racconto; i titoli stanno dentro le schede e
 * «Pubblica» è in basso (1.7.1; nella 1.6.8 le pastiglie piccole non sono piaciute).
 */
const isAndroid = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
const MEDIA_ACCEPT = "image/*,video/mp4,video/quicktime,video/webm";

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function NewPostPage() {
  const me = useCurrentUser();
  const friends = useFriends();
  const create = useCreatePost();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Le persone del post, nell'ordine in cui le hai toccate (la prima è quella principale). Dalla 1.7.0 più di una.
  const [targets, setTargets] = useState<string[]>(() => {
    const p = params.get("persona");
    return p ? [p] : [];
  });
  const [q, setQ] = useState("");
  const [body, setBody] = useState("");
  const [vote, setVote] = useState<VoteParse>({ ok: false, error: null });
  const [touched, setTouched] = useState(false);
  const [progress, setProgress] = useState(0);
  const upload = useUploadPostMedia(setProgress);
  const [photo, setPhoto] = useState<UploadedMedia | null>(null);
  // «Solo amici stretti» (dalla 2.10.0): il post lo vedono le persone e, dei loro amici, solo i tuoi amici stretti.
  const [closeOnly, setCloseOnly] = useState(false);
  const toast = useToast();
  const closeCount = friends.data?.closeIds.length ?? 0;
  const toggleClose = () => {
    if (!closeOnly && closeCount === 0) {
      toast({ message: "Non hai ancora scelto i tuoi amici stretti.", actionLabel: "Scegli", onAction: () => navigate("/amici/stretti") });
      return;
    }
    setCloseOnly((v) => !v);
  };

  // In cima «Io», poi gli amici in ordine alfabetico; la ricerca filtra per nome o username.
  const people = useMemo<UserPublic[]>(() => {
    const list = [...(friends.data?.friends ?? [])].sort((a, b) => a.displayName.localeCompare(b.displayName, "it"));
    return [me, ...list];
  }, [friends.data, me]);
  const term = norm(q.trim().replace(/^@/, ""));
  const shown = term ? people.filter((u) => norm(u.displayName).includes(term) || norm(u.username).includes(term)) : people;
  const noFriends = friends.isSuccess && friends.data.friends.length === 0;

  const selfIn = targets.includes(me.id);
  const errors = {
    target: targets.length === 0 ? "Scegli almeno una persona." : undefined,
    // Dalla 2.8.0 il racconto è facoltativo se c'è una foto o un video.
    body: !body.trim() && !photo ? "Racconta cosa è successo o aggiungi una foto o un video." : undefined,
    // Se nel post ci sei anche tu non dai aura: decidono gli amici.
    vote: !selfIn && !vote.ok ? (vote.error ?? "Scegli quanta aura dare.") : undefined,
  };
  const valid = !errors.target && !errors.body && !errors.vote;
  const selected = targets.map((id) => people.find((u) => u.id === id)).filter((u): u is UserPublic => !!u);
  // Nomi brevi delle persone scelte, senza te («Marco», «Marco e Luca»…).
  const names = joinNames(selected.filter((u) => u.id !== me.id).map((u) => u.displayName.split(" ")[0]!));
  const multi = targets.length > 1;
  const full = targets.length >= LIMITS.postPeopleMax;
  const toggle = (id: string) =>
    setTargets((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= LIMITS.postPeopleMax ? cur : [...cur, id]));

  return (
    <>
      <TopBar title="Nuovo post" back="/" />
      {/* pb-0: «Pubblica» fa già da fondo. flex-1 (dalla 1.7.2): la pagina riempie lo schermo, il racconto si allunga
          e «Pubblica» sta in fondo invece che subito sotto le schede. */}
      <Page className="flex flex-1 flex-col pb-0!">
        <form
          id="new-post"
          noValidate
          autoComplete="off"
          className="flex flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (!valid) return;
            create.mutate(
              {
                targetUserIds: targets,
                body: body.trim(),
                proposedValue: !selfIn && vote.ok ? vote.value : undefined,
                imageKey: photo?.key,
                audience: closeOnly ? "close" : "friends",
              },
              { onSuccess: (p) => navigate(`/p/${p.id}`, { replace: true }) },
            );
          }}
        >
          {/* 1. Chi e quanta aura: le foto grandi degli amici (anche più di una, dalla 1.7.0) e sotto l'aura.
              I titoli stanno dentro le schede, come nel tutorial (1.7.1). */}
          <div className="mb-4">
            <div className={cx(card, "p-4")}>
              <h2 className="mb-2 px-1 text-sm font-semibold text-muted">
                Su chi? <span className="font-normal">{full ? `Al massimo ${LIMITS.postPeopleMax} persone.` : "Puoi sceglierne più di una."}</span>
              </h2>
              {friends.isPending ? (
                <Spinner className="text-brand-ink" />
              ) : friends.isError ? (
                <ErrorBox error={friends.error} />
              ) : (
                <>
                  {people.length > 6 && (
                    <div className="relative mb-2">
                      <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
                      <input
                        type="search"
                        {...noAutofill}
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Cerca tra i tuoi amici"
                        aria-label="Cerca tra i tuoi amici"
                        enterKeyHint="search"
                        className={cx(inputClass, "h-12 rounded-full border-transparent bg-fill pl-11 [&::-webkit-search-cancel-button]:hidden")}
                      />
                    </div>
                  )}
                  <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pt-1 pb-2" role="group" aria-label="Chi riguarda il post">
                    {shown.map((u) => {
                      const on = targets.includes(u.id);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          role="checkbox"
                          aria-checked={on}
                          disabled={!on && full}
                          onClick={() => toggle(u.id)}
                          className="flex w-[4.5rem] shrink-0 flex-col items-center gap-1.5 rounded-2xl py-1 transition-transform duration-300 ease-spring active:scale-95 disabled:opacity-40"
                        >
                          <span className="relative block leading-none">
                            <Avatar user={u} size={56} className={cx("ring-offset-2 ring-offset-card transition-shadow", on ? "ring-4 ring-brand" : "ring-0 opacity-80")} />
                            {on && (
                              <span className="absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-full bg-brand text-white ring-2 ring-card">
                                <CheckIcon className="size-4" strokeWidth={3} />
                              </span>
                            )}
                          </span>
                          <span className={cx("w-full truncate text-center text-sm", on ? "font-bold text-brand-ink" : "font-semibold text-muted")}>
                            {u.id === me.id ? "Io" : u.displayName.split(" ")[0]}
                          </span>
                        </button>
                      );
                    })}
                    {shown.length === 0 && <p className="py-6 text-base text-muted">Nessun amico con «{q.trim()}».</p>}
                  </div>
                  {noFriends && (
                    <EmptyState emoji="🤝" title="Ancora nessun amico">
                      Puoi scrivere solo su di te o sui tuoi amici, e a dare aura sono gli amici della persona.{" "}
                      <Link to="/amici" className="font-semibold text-brand-ink">
                        Trova amici
                      </Link>
                    </EmptyState>
                  )}
                </>
              )}
              {touched && errors.target && <p className="px-1 text-sm font-semibold text-bad-ink">{errors.target}</p>}
              <div className="mt-2 border-t border-line pt-3">
                {selfIn ? (
                  <>
                    <h2 className="px-1 text-sm font-semibold text-muted">Aura</h2>
                    <p className="mt-1 px-1 text-base text-muted">
                      {multi
                        ? "Ci sei anche tu: chi è nel post non dà aura, la danno gli amici."
                        : "È su di te: non ti dai aura da solo, te la danno i tuoi amici."}
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="mb-2 px-1 text-sm font-semibold text-muted">Quanta aura?</h2>
                    <AuraPicker onChange={setVote} />
                    {touched && !vote.ok && !vote.error && <p className="mt-2 text-center text-sm font-semibold text-bad-ink">{errors.vote}</p>}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 2. Foto o video e cosa è successo: una scheda sola (dalla 1.7.1) */}
          <div className="mb-4 flex flex-1 flex-col">
            <div className={cx(card, "flex flex-1 flex-col p-4")}>
              <div>
                {photo ? (
                  <div className="relative overflow-hidden rounded-2xl bg-fill">
                    {photo.type === "video" ? (
                      <video src={`${photo.url}#t=0.1`} controls playsInline preload="metadata" className="max-h-72 w-full bg-black" />
                    ) : (
                      <img src={photo.url} alt="Anteprima della foto" className="max-h-72 w-full object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() => setPhoto(null)}
                      aria-label={photo.type === "video" ? "Rimuovi il video" : "Rimuovi la foto"}
                      className="glass absolute top-2 right-2 grid size-11 place-items-center rounded-full text-ink transition-transform duration-300 ease-spring active:scale-90"
                    >
                      <CloseIcon className="size-5" />
                    </button>
                  </div>
                ) : (
                  <MediaPicker pending={upload.isPending} progress={progress} onFile={(file) => upload.mutate(file, { onSuccess: setPhoto })} />
                )}
                {upload.error && (
                  <div className="mt-2">
                    <ErrorBox error={upload.error} />
                  </div>
                )}
              </div>
              <div className={cx("relative mt-3 flex flex-1 flex-col rounded-2xl bg-fill transition-shadow focus-within:ring-2 focus-within:ring-brand/40", touched && errors.body && "ring-2 ring-bad")}>
                <textarea
                  {...noAutofill}
                  aria-label="Cosa è successo?"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={LIMITS.postBodyMax}
                  placeholder={names && !selfIn ? `Cosa ${multi ? "hanno" : "ha"} fatto ${names}?` : "Cosa è successo?"}
                  rows={2}
                  aria-invalid={touched && !!errors.body}
                  className="block min-h-[5.5rem] w-full flex-1 resize-none bg-transparent px-4 pt-3 pb-6 text-base leading-relaxed text-ink outline-none placeholder:text-muted"
                />
                <span className="pointer-events-none absolute right-3.5 bottom-2 text-xs text-muted tabular-nums">
                  {body.length}/{LIMITS.postBodyMax}
                </span>
              </div>
              {touched && errors.body && <p className="mt-1.5 px-1 text-sm font-semibold text-bad-ink">{errors.body}</p>}
            </div>
          </div>

          {create.error && <ErrorBox error={create.error} />}

          {/* «Pubblica» in basso, sotto il pollice (dalla 1.7.1; prima stava in alto a destra). Resta attaccato al fondo dello schermo mentre si scorre. */}
          {/* Accanto, «Amici stretti» (dalla 2.10.0): sulla stessa riga per non togliere spazio al racconto. */}
          <div className="sticky bottom-0 z-10 -mx-4 flex gap-2 bg-linear-to-t from-canvas from-60% to-transparent px-4 pt-2 pb-(--tabbar-bottom) lg:-mx-6 lg:px-6 lg:pb-6">
            <button
              type="button"
              role="switch"
              aria-checked={closeOnly}
              aria-label="Solo amici stretti"
              onClick={toggleClose}
              className={cx(
                "flex h-14 w-[8.25rem] shrink-0 items-center gap-1.5 rounded-full px-4 text-[0.9375rem] leading-tight font-semibold transition duration-300 ease-spring active:scale-95",
                closeOnly ? "bg-info-soft text-info-ink ring-2 ring-info-ink/30" : "bg-card text-muted shadow-[0_8px_24px_-14px_rgb(0_0_0/0.3)]",
              )}
            >
              <StarIcon className="size-5" fill={closeOnly ? "currentColor" : "none"} />
              <span className="text-left">
                {closeOnly ? "Solo amici" : "Amici"}
                <br />
                stretti
              </span>
            </button>
            <button
              type="submit"
              disabled={create.isPending || upload.isPending}
              className="glass-tint flex h-14 min-w-0 flex-1 items-center justify-center gap-2 rounded-full text-lg font-semibold transition-transform duration-300 ease-spring active:scale-[.97] disabled:opacity-50"
            >
              {create.isPending && <Spinner className="size-5" />}
              Pubblica
            </button>
          </div>
        </form>
      </Page>
    </>
  );
}

/** Schede bianche come nel tutorial: angoli morbidi e un'ombra leggera. */
const card = "rounded-3xl bg-card shadow-[0_8px_24px_-14px_rgb(0_0_0/0.3)]";

function MediaPicker({ pending, progress, onFile }: { pending: boolean; progress: number; onFile: (file: File) => void }) {
  const pct = Math.round(progress * 100);
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onFile(file);
  };

  if (pending) {
    return (
      <div className="relative flex h-14 items-center gap-3 overflow-hidden rounded-2xl bg-fill px-3 text-base font-semibold text-brand-ink">
        <Spinner className="size-5" />
        Caricamento… {pct}%
        <span className="absolute inset-x-0 bottom-0 h-1 bg-brand transition-all" style={{ width: `${pct}%` }} />
      </div>
    );
  }

  const tile = "grid size-12 shrink-0 cursor-pointer place-items-center rounded-2xl bg-fill text-brand-ink transition duration-300 ease-spring active:scale-90";
  const hint = (text: string) => <span className="min-w-0 text-sm leading-snug text-muted">{text}</span>;

  if (!isAndroid) {
    return (
      <label className="flex cursor-pointer items-center gap-3 rounded-2xl transition active:scale-[.99]">
        <span className={tile}>
          <ImageIcon className="size-6" />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-semibold text-brand-ink">Aggiungi una foto o un video</span>
          {hint(`Facoltativa · video fino a ${MAX_VIDEO_MB} MB`)}
        </span>
        <input type="file" accept={MEDIA_ACCEPT} className="sr-only" onChange={onChange} />
      </label>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <label className={tile} aria-label="Scatta una foto">
        <CameraIcon className="size-6" />
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onChange} />
      </label>
      <label className={tile} aria-label="Registra un video">
        <VideoIcon className="size-6" />
        <input type="file" accept="video/*" capture="environment" className="sr-only" onChange={onChange} />
      </label>
      <label className={tile} aria-label="Scegli dalla galleria">
        <ImageIcon className="size-6" />
        <input type="file" accept="image/*,video/*" className="sr-only" onChange={onChange} />
      </label>
      <span className="ml-1">{hint(`Foto o video, se vuoi · video fino a ${MAX_VIDEO_MB} MB`)}</span>
    </div>
  );
}
