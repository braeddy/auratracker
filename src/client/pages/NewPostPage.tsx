import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { joinNames } from "../../shared/people";
import { offenseError } from "../../shared/moderation";
import { LIMITS } from "../../shared/schemas";
import type { UserPublic } from "../../shared/types";
import { useFriends } from "../../common/friends";
import { useCreatePost } from "../../common/posts";
import { MAX_VIDEO_MB, useUploadPostMedia, type UploadedMedia } from "../api/uploads";
import { Avatar } from "../components/Avatar";
import { CameraIcon, CheckIcon, CloseIcon, ImageIcon, PlusIcon, SearchIcon, VideoIcon } from "../components/icons";
import { EmptyState, ErrorBox, Page, Spinner, TopBar, cx, inputClass, noAutofill } from "../components/ui";
import { AuraPicker, type VoteParse } from "../components/AuraPicker";
import { useCurrentUser } from "../lib/currentUser";
import { clearDraft, loadDraft, saveDraft } from "../../common/draft";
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
  const toast = useToast();
  // La bozza lasciata l'ultima volta (dalla 2.18.0), letta una volta sola all'apertura.
  const [draft] = useState(() => loadDraft<UploadedMedia>(me.id));
  // Le persone del post, nell'ordine in cui le hai toccate (la prima è quella principale). Dalla 1.7.0 più di una.
  // Con ?persona= (da un profilo) vale quella persona, anche se nella bozza ce n'erano altre.
  const [targets, setTargets] = useState<string[]>(() => {
    const p = params.get("persona");
    return p ? [p] : (draft?.targets.slice(0, LIMITS.postPeopleMax) ?? []);
  });
  const [q, setQ] = useState("");
  const [body, setBody] = useState(() => draft?.body.slice(0, LIMITS.postBodyMax) ?? "");
  const [vote, setVote] = useState<VoteParse>(() => (draft?.vote ? { ok: true, value: draft.vote } : { ok: false, error: null }));
  const [pickerKey, setPickerKey] = useState(0); // cambia per riportare a zero l'aura quando si scarta la bozza
  const [touched, setTouched] = useState(false);
  const [progress, setProgress] = useState(0);
  const upload = useUploadPostMedia(setProgress);
  // Foto e video del post, nell'ordine scelto (dalla 2.18.0 fino a LIMITS.postMediaMax; prima uno solo).
  const [media, setMedia] = useState<UploadedMedia[]>(() => draft?.media.slice(0, LIMITS.postMediaMax) ?? []);
  // Caricamento di più file uno dopo l'altro: quale si sta caricando e quanti sono.
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null);
  const published = useRef(false);

  // Bozza: si salva mentre si scrive (dopo un attimo) e si cancella pubblicando.
  const voteValue = vote.ok ? vote.value : null;
  useEffect(() => {
    if (published.current) return;
    const t = setTimeout(() => saveDraft(me.id, { targets, body, vote: voteValue, media }), 400);
    return () => clearTimeout(t);
  }, [me.id, targets, body, voteValue, media]);

  // All'apertura, se c'era una bozza, lo dice e la si può scartare. Un attimo dopo: il toast si chiude da solo
  // quando cambia la pagina, e quell'effetto gira dopo questo.
  useEffect(() => {
    if (!draft) return;
    const t = setTimeout(() => toast({
      message: "Bozza ripresa",
      actionLabel: "Scarta",
      duration: 6000,
      onAction: () => {
        clearDraft(me.id);
        setTargets(params.get("persona") ? [params.get("persona")!] : []);
        setBody("");
        setVote({ ok: false, error: null });
        setPickerKey((k) => k + 1);
        setMedia([]);
        setTouched(false);
      },
    }), 300);
    return () => clearTimeout(t);
    // una volta sola, all'apertura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Carica i file scelti uno alla volta, finché c'è posto. */
  async function addFiles(files: File[]) {
    const room = LIMITS.postMediaMax - media.length;
    const list = files.slice(0, Math.max(0, room));
    if (files.length > room) {
      toast({ message: `Al massimo ${LIMITS.postMediaMax} foto o video per post: ${room > 0 ? `aggiunti i primi ${room}` : "non ne puoi aggiungere altri"}.` });
    }
    for (let i = 0; i < list.length; i++) {
      setBatch({ done: i, total: list.length });
      try {
        const m = await upload.mutateAsync(list[i]!);
        setMedia((cur) => (cur.length >= LIMITS.postMediaMax ? cur : [...cur, m]));
      } catch {
        break; // l'errore resta in upload.error
      }
    }
    setBatch(null);
  }

  // In cima «Io», poi gli amici in ordine alfabetico; la ricerca filtra per nome o username.
  const people = useMemo<UserPublic[]>(() => {
    const list = [...(friends.data?.friends ?? [])].sort((a, b) => a.displayName.localeCompare(b.displayName, "it"));
    return [me, ...list];
  }, [friends.data, me]);
  const term = norm(q.trim().replace(/^@/, ""));
  const shown = term ? people.filter((u) => norm(u.displayName).includes(term) || norm(u.username).includes(term)) : people;
  const noFriends = friends.isSuccess && friends.data.friends.length === 0;

  const selfIn = targets.includes(me.id);
  // Foto o video di altre persone (dalla 2.23.0): il post aspetta il loro sì, e se dicono no esce solo il testo.
  const needsConsent = media.length > 0 && targets.some((id) => id !== me.id);
  // Filtro dei testi offensivi (dalla 2.24.0): si vede subito, mentre si scrive.
  const offense = offenseError(body);
  const errors = {
    target: targets.length === 0 ? "Scegli almeno una persona." : undefined,
    // Dalla 2.8.0 il racconto è facoltativo se c'è una foto o un video (non se le foto sono di altri: 2.23.0).
    body: offense
      ? offense
      : !body.trim()
      ? media.length === 0
        ? "Racconta cosa è successo o aggiungi una foto o un video."
        : needsConsent
          ? "Scrivi cosa è successo: se le foto non vengono approvate, il post esce solo con il testo."
          : undefined
      : undefined,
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
                // la prima anche in imageKey, come prima della 2.18.0
                imageKey: media[0]?.key,
                imageKeys: media.length > 1 ? media.map((m) => m.key) : undefined,
              },
              {
                onSuccess: (p) => {
                  published.current = true;
                  clearDraft(me.id);
                  if (p.awaiting)
                    toast({
                      message: `Post pronto: esce quando ${p.awaiting.pending.length > 1 ? "le persone approvano" : `${p.awaiting.pending[0]?.displayName.split(" ")[0] ?? "la persona"} approva`} foto e video. Se dicono no, esce solo il testo.`,
                    });
                  navigate(`/p/${p.id}`, { replace: true });
                },
              },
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
                    <AuraPicker key={pickerKey} onChange={setVote} initial={pickerKey === 0 ? draft?.vote : null} />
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
                {media.length > 0 ? (
                  <MediaStrip media={media} batch={batch} progress={progress} onRemove={(key) => setMedia((cur) => cur.filter((m) => m.key !== key))} onFiles={(f) => void addFiles(f)} />
                ) : (
                  <MediaPicker batch={batch} progress={progress} onFiles={(f) => void addFiles(f)} />
                )}
                {upload.error && (
                  <div className="mt-2">
                    <ErrorBox error={upload.error} />
                  </div>
                )}
              </div>
              <div className={cx("relative mt-3 flex flex-1 flex-col rounded-2xl bg-fill transition-shadow focus-within:ring-2 focus-within:ring-brand/40", (touched || offense) && errors.body && "ring-2 ring-bad")}>
                <textarea
                  {...noAutofill}
                  aria-label="Cosa è successo?"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={LIMITS.postBodyMax}
                  placeholder={names && !selfIn ? `Cosa ${multi ? "hanno" : "ha"} fatto ${names}?` : "Cosa è successo?"}
                  rows={2}
                  aria-invalid={(touched || !!offense) && !!errors.body}
                  className="block min-h-[5.5rem] w-full flex-1 resize-none bg-transparent px-4 pt-3 pb-6 text-base leading-relaxed text-ink outline-none placeholder:text-muted"
                />
                <span className="pointer-events-none absolute right-3.5 bottom-2 text-xs text-muted tabular-nums">
                  {body.length}/{LIMITS.postBodyMax}
                </span>
              </div>
              {(touched || offense) && errors.body && <p className="mt-1.5 px-1 text-sm font-semibold text-bad-ink">{errors.body}</p>}
              {needsConsent && !((touched || offense) && errors.body) && (
                <p className="mt-1.5 px-1 text-sm text-muted">
                  📸 Con foto o video di {names || "altri"} il post aspetta il loro sì. Se dicono no, esce solo il testo.
                </p>
              )}
            </div>
          </div>

          {create.error && <ErrorBox error={create.error} />}

          {/* «Pubblica» in basso, sotto il pollice (dalla 1.7.1; prima stava in alto a destra). Resta attaccato al fondo dello schermo mentre si scorre. */}
          <div className="sticky bottom-0 z-10 -mx-4 bg-linear-to-t from-canvas from-60% to-transparent px-4 pt-2 pb-(--tabbar-bottom) lg:-mx-6 lg:px-6 lg:pb-6">
            <button
              type="submit"
              disabled={create.isPending || !!batch}
              className="glass-tint flex h-14 w-full items-center justify-center gap-2 rounded-full text-lg font-semibold transition-transform duration-300 ease-spring active:scale-[.97] disabled:opacity-50"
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

type Batch = { done: number; total: number } | null;

/** Testo dell'avanzamento: «Caricamento… 40%» o, con più file, «Caricamento 2 di 4… 40%». */
const progressText = (batch: NonNullable<Batch>, progress: number) =>
  `Caricamento${batch.total > 1 ? ` ${batch.done + 1} di ${batch.total}` : ""}… ${Math.round(progress * 100)}%`;

/** I file scelti in un campo (anche più di uno), poi il campo si svuota per poterli scegliere di nuovo. */
const takeFiles = (e: React.ChangeEvent<HTMLInputElement>, onFiles: (files: File[]) => void) => {
  const files = [...(e.target.files ?? [])];
  e.target.value = "";
  if (files.length) onFiles(files);
};

/**
 * Foto e video già aggiunti (dalla 2.18.0): una fila di miniature quadrate con la × per toglierle, il numero in
 * basso a sinistra e alla fine il riquadro «+» per aggiungerne altre. Occupa poco, così tutto sta ancora in una
 * schermata (prima c'era un'anteprima grande di una foto sola).
 */
function MediaStrip({
  media,
  batch,
  progress,
  onRemove,
  onFiles,
}: {
  media: UploadedMedia[];
  batch: Batch;
  progress: number;
  onRemove: (key: string) => void;
  onFiles: (files: File[]) => void;
}) {
  const full = media.length >= LIMITS.postMediaMax;
  return (
    <div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pt-1 pb-1" role="list" aria-label="Foto e video del post">
        {media.map((m, i) => (
          <div key={m.key} role="listitem" className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-fill">
            {m.type === "video" ? (
              <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" className="pointer-events-none size-full bg-black object-cover" aria-hidden />
            ) : (
              <img src={m.url} alt="" className="size-full object-cover" />
            )}
            {m.type === "video" && (
              <span className="absolute bottom-1 left-1 grid size-6 place-items-center rounded-full bg-black/50 text-white">
                <VideoIcon className="size-3.5" />
              </span>
            )}
            {media.length > 1 && (
              <span className="absolute top-1 left-1 grid size-5 place-items-center rounded-full bg-black/50 text-[0.6875rem] font-bold text-white tabular-nums">{i + 1}</span>
            )}
            <button
              type="button"
              onClick={() => onRemove(m.key)}
              aria-label={`Rimuovi ${m.type === "video" ? "il video" : "la foto"} ${i + 1}`}
              className="absolute top-0 right-0 grid size-9 place-items-center"
            >
              <span className="grid size-6 place-items-center rounded-full bg-black/60 text-white">
                <CloseIcon className="size-3.5" strokeWidth={3} />
              </span>
            </button>
          </div>
        ))}
        {batch ? (
          <div className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-fill text-brand-ink" role="status" aria-label={progressText(batch, progress)}>
            <Spinner className="size-6" />
            <span className="absolute inset-x-0 bottom-0 h-1 bg-brand transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        ) : (
          !full && (
            <label className="grid size-20 shrink-0 cursor-pointer place-items-center rounded-2xl border-2 border-dashed border-line text-brand-ink transition duration-300 ease-spring active:scale-95" aria-label="Aggiungi altre foto o video">
              <PlusIcon className="size-7" />
              <input type="file" accept={isAndroid ? "image/*,video/*" : MEDIA_ACCEPT} multiple className="sr-only" onChange={(e) => takeFiles(e, onFiles)} />
            </label>
          )
        )}
      </div>
      <p className="mt-1 px-1 text-sm text-muted" aria-live="polite">
        {batch ? progressText(batch, progress) : full ? `Al massimo ${LIMITS.postMediaMax}.` : `${media.length} di ${LIMITS.postMediaMax} · tocca + per aggiungerne altre`}
      </p>
    </div>
  );
}

function MediaPicker({ batch, progress, onFiles }: { batch: Batch; progress: number; onFiles: (files: File[]) => void }) {
  const pct = Math.round(progress * 100);
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => takeFiles(e, onFiles);

  if (batch) {
    return (
      <div className="relative flex h-14 items-center gap-3 overflow-hidden rounded-2xl bg-fill px-3 text-base font-semibold text-brand-ink">
        <Spinner className="size-5" />
        {progressText(batch, progress)}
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
          <span className="block text-base font-semibold text-brand-ink">Aggiungi foto o video</span>
          {hint(`Facoltativi · fino a ${LIMITS.postMediaMax}, video fino a ${MAX_VIDEO_MB} MB`)}
        </span>
        <input type="file" accept={MEDIA_ACCEPT} multiple className="sr-only" onChange={onChange} />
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
        <input type="file" accept="image/*,video/*" multiple className="sr-only" onChange={onChange} />
      </label>
      <span className="ml-1">{hint(`Foto o video, se vuoi · fino a ${LIMITS.postMediaMax}`)}</span>
    </div>
  );
}
