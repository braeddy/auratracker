import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { joinNames } from "../../shared/people";
import { LIMITS } from "../../shared/schemas";
import type { UserPublic } from "../../shared/types";
import { useFriends } from "../api/friends";
import { useCreatePost } from "../api/posts";
import { MAX_VIDEO_MB, useUploadPostMedia, type UploadedMedia } from "../api/uploads";
import { Avatar } from "../components/Avatar";
import { CameraIcon, CloseIcon, ImageIcon, SearchIcon, VideoIcon } from "../components/icons";
import { EmptyState, ErrorBox, Page, Spinner, TopBar, cx, inputClass } from "../components/ui";
import { VoteInput, type VoteParse } from "../components/VoteInput";
import { useCurrentUser } from "../lib/currentUser";

/**
 * Su Android un solo campo con «image/*» e tipi video precisi apre Google Foto (o il selettore
 * di documenti) invece di offrire fotocamera e galleria. Lì mostriamo tre pulsanti espliciti:
 * «capture» apre direttamente la fotocamera o la videocamera, «Galleria» il selettore di foto e video.
 * Su iPhone e computer il campo unico funziona già (iOS offre fotocamera e libreria nel suo menu).
 * Dalla 1.6.8 la pagina riprende la schermata del tutorial: una scheda con «Su chi?» a pastiglie,
 * il racconto in un riquadro morbido e la riga della foto; sotto, una scheda per l'aura.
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
    body: !body.trim() ? "Racconta cosa è successo." : undefined,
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
      <TopBar
        title="Nuovo post"
        back="/"
        right={
          <button
            type="submit"
            form="new-post"
            disabled={create.isPending || upload.isPending}
            className="glass-tint inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-base font-semibold transition-transform duration-300 ease-spring active:scale-95 disabled:opacity-50"
          >
            {create.isPending && <Spinner className="size-5" />}
            Pubblica
          </button>
        }
      />
      <Page>
        <form
          id="new-post"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (!valid) return;
            create.mutate(
              { targetUserIds: targets, body: body.trim(), proposedValue: !selfIn && vote.ok ? vote.value : undefined, imageKey: photo?.key },
              { onSuccess: (p) => navigate(`/p/${p.id}`, { replace: true }) },
            );
          }}
        >
          {/* Come nel tutorial (dalla 1.6.8): una sola scheda con «Su chi?», il racconto e la foto; sotto l'aura. */}
          <div className={cx(card, "p-4")}>
            <p className="px-1 text-sm font-semibold text-muted">
              Su chi? <span className="font-normal">{full ? `Al massimo ${LIMITS.postPeopleMax} persone.` : "Puoi sceglierne più di una."}</span>
            </p>
            {friends.isPending ? (
              <Spinner className="mt-2 text-brand-ink" />
            ) : friends.isError ? (
              <div className="mt-2">
                <ErrorBox error={friends.error} />
              </div>
            ) : (
              <>
                {people.length > 6 && (
                  <div className="relative mt-2">
                    <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" />
                    <input
                      type="search"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      placeholder="Cerca tra i tuoi amici"
                      aria-label="Cerca tra i tuoi amici"
                      enterKeyHint="search"
                      className={cx(inputClass, "h-11 rounded-full border-transparent bg-fill pl-10 [&::-webkit-search-cancel-button]:hidden")}
                    />
                  </div>
                )}
                <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Chi riguarda il post">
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
                        className={cx(
                          "inline-flex h-11 shrink-0 items-center gap-2 rounded-full pr-4 pl-1.5 text-base font-semibold transition duration-300 ease-spring active:scale-95 disabled:opacity-40",
                          on ? "bg-brand text-white shadow-[0_6px_16px_-8px_var(--color-brand)]" : "bg-fill text-ink",
                        )}
                      >
                        <Avatar user={u} size={32} />
                        {u.id === me.id ? "Io" : u.displayName.split(" ")[0]}
                      </button>
                    );
                  })}
                  {shown.length === 0 && <p className="py-2.5 text-base text-muted">Nessun amico con «{q.trim()}».</p>}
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
            {touched && errors.target && <p className="mt-1 px-1 text-sm font-semibold text-bad-ink">{errors.target}</p>}

            <div className={cx("relative mt-4 rounded-2xl bg-fill transition-shadow focus-within:ring-2 focus-within:ring-brand/40", touched && errors.body && "ring-2 ring-bad")}>
              <textarea
                aria-label="Cosa è successo?"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={LIMITS.postBodyMax}
                placeholder={names && !selfIn ? `Cosa ${multi ? "hanno" : "ha"} fatto ${names}?` : "Cosa è successo?"}
                rows={4}
                aria-invalid={touched && !!errors.body}
                className="block min-h-32 w-full resize-none bg-transparent px-4 pt-3 pb-7 text-base leading-relaxed text-ink outline-none placeholder:text-muted"
              />
              <span className="pointer-events-none absolute right-3.5 bottom-2 text-xs text-muted tabular-nums">
                {body.length}/{LIMITS.postBodyMax}
              </span>
            </div>
            {touched && errors.body && <p className="mt-1.5 px-1 text-sm font-semibold text-bad-ink">{errors.body}</p>}

            <div className="mt-3">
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
          </div>

          {/* L'aura: una scheda sua, come nel tutorial */}
          <div className={cx(card, "mt-4 p-4")}>
            {selfIn ? (
              <>
                <p className="px-1 text-sm font-semibold text-muted">Aura</p>
                <p className="mt-1 px-1 text-base">
                  {multi
                    ? "Ci sei anche tu: chi è nel post non dà aura, la danno gli amici."
                    : "È su di te: non ti dai aura da solo, te la danno i tuoi amici."}
                </p>
              </>
            ) : (
              <>
                <p className="mb-2 px-1 text-sm font-semibold text-muted">
                  Quanta aura{names ? ` a ${multi ? "ciascuno" : names}` : ""}?
                </p>
                <VoteInput big onChange={setVote} subject={names || undefined} />
                {touched && !vote.ok && !vote.error && <p className="mt-2 text-center text-sm font-semibold text-bad-ink">{errors.vote}</p>}
              </>
            )}
          </div>
          <p className="mt-2 mb-4 px-2 text-sm text-muted">
            {selfIn
              ? "I tuoi amici potranno aggiungere o togliere aura quando vogliono."
              : multi
                ? `L'aura che scegli va a ciascuno: ${names}. Poi anche i loro amici possono aggiungerne o toglierne.`
                : `L'aura che scegli si somma subito a ${names || "quella della persona"}. Poi anche gli altri suoi amici possono aggiungerne o toglierne.`}
          </p>

          {create.error && <ErrorBox error={create.error} />}
        </form>
      </Page>
    </>
  );
}

/** La scheda del tutorial: bianca, angoli morbidi e un'ombra leggera. */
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
