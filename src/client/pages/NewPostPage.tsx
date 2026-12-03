import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { LIMITS } from "../../shared/schemas";
import type { UserPublic } from "../../shared/types";
import { useFriends } from "../api/friends";
import { useCreatePost } from "../api/posts";
import { MAX_VIDEO_MB, useUploadPostMedia, type UploadedMedia } from "../api/uploads";
import { Avatar } from "../components/Avatar";
import { CameraIcon, CheckIcon, CloseIcon, ImageIcon, SearchIcon, VideoIcon } from "../components/icons";
import { EmptyState, ErrorBox, Page, Section, Spinner, TopBar, cx, inputClass } from "../components/ui";
import { VoteInput, type VoteParse } from "../components/VoteInput";
import { useCurrentUser } from "../lib/currentUser";

/**
 * Su Android un solo campo con «image/*» e tipi video precisi apre Google Foto (o il selettore
 * di documenti) invece di offrire fotocamera e galleria. Lì mostriamo tre pulsanti espliciti:
 * «capture» apre direttamente la fotocamera o la videocamera, «Galleria» il selettore di foto e video.
 * Su iPhone e computer il campo unico funziona già (iOS offre fotocamera e libreria nel suo menu).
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
  const [target, setTarget] = useState<string | null>(params.get("persona"));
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

  const errors = {
    target: !target ? "Scegli la persona." : undefined,
    body: !body.trim() ? "Racconta cosa è successo." : undefined,
    // Sui post su di sé l'autore non dà aura: decidono gli amici.
    vote: target !== me.id && !vote.ok ? (vote.error ?? "Scegli quanta aura dare.") : undefined,
  };
  const valid = !errors.target && !errors.body && !errors.vote;
  const selected = people.find((u) => u.id === target);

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
              { targetUserId: target!, body: body.trim(), proposedValue: target !== me.id && vote.ok ? vote.value : undefined, imageKey: photo?.key },
              { onSuccess: (p) => navigate(`/p/${p.id}`, { replace: true }) },
            );
          }}
        >
          {/* 1. Chi e quanta aura: le due scelte che contano, insieme */}
          <Section title={target === me.id ? "Su chi" : "Chi e quanta aura"}>
            <div className="rounded-2xl bg-card p-4">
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
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Cerca tra i tuoi amici"
                        aria-label="Cerca tra i tuoi amici"
                        enterKeyHint="search"
                        className={cx(inputClass, "h-12 rounded-full border-transparent bg-fill pl-11 [&::-webkit-search-cancel-button]:hidden")}
                      />
                    </div>
                  )}
                  <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pt-1 pb-2" role="radiogroup" aria-label="Chi riguarda il post">
                    {shown.map((u) => {
                      const on = target === u.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => setTarget(u.id)}
                          className="flex w-[5.25rem] shrink-0 flex-col items-center gap-1.5 rounded-2xl py-1 transition-transform duration-300 ease-spring active:scale-95"
                        >
                          <span className="relative block leading-none">
                            <Avatar user={u} size={68} className={cx("ring-offset-2 ring-offset-card transition-shadow", on ? "ring-4 ring-brand" : "ring-0 opacity-80")} />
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
              {target === me.id ? (
                <p className="mt-3 border-t border-line px-1 pt-4 text-base text-muted">È su di te: non ti dai aura da solo, te la danno i tuoi amici.</p>
              ) : (
                <>
                  <div className="mt-3 border-t border-line pt-4">
                    <VoteInput big onChange={setVote} subject={selected ? selected.displayName.split(" ")[0] : undefined} />
                  </div>
                  {touched && !vote.ok && !vote.error && <p className="mt-2 text-center text-sm font-semibold text-bad-ink">{errors.vote}</p>}
                </>
              )}
            </div>
            <p className="mt-2 px-1 text-sm text-muted">
              {target === me.id
                ? "I tuoi amici potranno aggiungere o togliere aura quando vogliono."
                : `L'aura che scegli si somma subito a ${selected ? selected.displayName.split(" ")[0] : "quella della persona"}. Poi anche gli altri suoi amici possono aggiungerne o toglierne.`}
            </p>
          </Section>

          {/* 2. Foto o video */}
          <Section title="Foto o video">
            {photo ? (
              <div className="relative overflow-hidden rounded-2xl bg-card">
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
              <MediaPicker
                pending={upload.isPending}
                progress={progress}
                onFile={(file) => upload.mutate(file, { onSuccess: setPhoto })}
              />
            )}
            {upload.error && (
              <div className="mt-2">
                <ErrorBox error={upload.error} />
              </div>
            )}
            {!photo && !upload.isPending && <p className="mt-2 px-1 text-sm text-muted">Facoltativa. Video fino a {MAX_VIDEO_MB} MB (circa un minuto).</p>}
          </Section>

          {/* 3. Cosa è successo */}
          <Section title="Cosa è successo?" action={<span className="text-sm text-muted tabular-nums">{body.length}/{LIMITS.postBodyMax}</span>}>
            <textarea
              aria-label="Cosa è successo?"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={LIMITS.postBodyMax}
              placeholder="Es. Ha offerto da bere a tutto il locale 🍻"
              rows={4}
              aria-invalid={touched && !!errors.body}
              className={cx(inputClass, "block h-auto min-h-32 resize-none rounded-2xl border-transparent bg-card py-3 leading-relaxed", touched && errors.body && "border-bad")}
            />
            {touched && errors.body && <p className="mt-2 px-1 text-sm font-semibold text-bad-ink">{errors.body}</p>}
          </Section>

          {create.error && <ErrorBox error={create.error} />}
        </form>
      </Page>
    </>
  );
}

function MediaPicker({ pending, progress, onFile }: { pending: boolean; progress: number; onFile: (file: File) => void }) {
  const pct = Math.round(progress * 100);
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onFile(file);
  };

  if (pending) {
    return (
      <div className="relative flex min-h-16 items-center justify-center gap-2 overflow-hidden rounded-2xl bg-card px-4 text-base font-semibold text-brand-ink">
        <Spinner className="size-5" />
        Caricamento… {pct}%
        <span className="absolute inset-x-0 bottom-0 h-1 bg-brand transition-all" style={{ width: `${pct}%` }} />
      </div>
    );
  }

  if (!isAndroid) {
    return (
      <label className="relative flex min-h-16 cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-2xl bg-card px-4 text-base font-semibold text-brand-ink transition active:scale-[.98]">
        <CameraIcon className="size-5" />
        Aggiungi una foto o un video
        <input type="file" accept={MEDIA_ACCEPT} className="sr-only" onChange={onChange} />
      </label>
    );
  }

  const tile =
    "relative flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl bg-card px-2 py-2 text-sm font-semibold text-brand-ink transition active:scale-[.97]";
  return (
    <div className="grid grid-cols-3 gap-2">
      <label className={tile}>
        <CameraIcon className="size-6" />
        Foto
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onChange} />
      </label>
      <label className={tile}>
        <VideoIcon className="size-6" />
        Video
        <input type="file" accept="video/*" capture="environment" className="sr-only" onChange={onChange} />
      </label>
      <label className={tile}>
        <ImageIcon className="size-6" />
        Galleria
        <input type="file" accept="image/*,video/*" className="sr-only" onChange={onChange} />
      </label>
    </div>
  );
}
