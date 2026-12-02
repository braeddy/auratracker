import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { LIMITS } from "../../shared/schemas";
import { useMembers } from "../api/groups";
import { useCreatePost } from "../api/posts";
import { MAX_VIDEO_MB, useUploadPostMedia, type UploadedMedia } from "../api/uploads";
import { Avatar } from "../components/Avatar";
import { CameraIcon, CheckIcon, CloseIcon } from "../components/icons";
import { ErrorBox, Page, Section, Spinner, TopBar, cx, inputClass } from "../components/ui";
import { VoteInput, type VoteParse } from "../components/VoteInput";
import { useCurrentUser } from "../lib/currentUser";
import { useGroupContext } from "./GroupLayout";

export function NewPostPage() {
  const { group } = useGroupContext();
  const me = useCurrentUser();
  const members = useMembers(group.id);
  const create = useCreatePost(group.id);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [target, setTarget] = useState<string | null>(params.get("membro"));
  const [body, setBody] = useState("");
  const [vote, setVote] = useState<VoteParse>({ ok: false, error: null });
  const [touched, setTouched] = useState(false);
  const [progress, setProgress] = useState(0);
  const upload = useUploadPostMedia(group.id, setProgress);
  const [photo, setPhoto] = useState<UploadedMedia | null>(null);

  const errors = {
    target: !target ? "Scegli il membro interessato." : undefined,
    body: !body.trim() ? "Racconta cosa è successo." : undefined,
    vote: !vote.ok ? (vote.error ?? "Inserisci il tuo voto.") : undefined,
  };
  const valid = !errors.target && !errors.body && !errors.vote;
  const selected = members.data?.find((m) => m.user.id === target);

  return (
    <>
      <TopBar
        title="Nuovo post"
        subtitle={`${group.emoji} ${group.name}`}
        back={`/g/${group.id}`}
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
            if (!valid || !vote.ok) return;
            create.mutate(
              { targetUserId: target!, body: body.trim(), proposedValue: vote.value, imageKey: photo?.key },
              { onSuccess: () => navigate(`/g/${group.id}`, { replace: true }) },
            );
          }}
        >
          {/* 1. Chi e quanta aura: le due scelte che contano, insieme */}
          <Section title={target === me.id ? "Su chi e quanta aura proponi" : "Chi e quanta aura"}>
            <div className="rounded-2xl bg-card p-4">
              {members.isPending ? (
                <Spinner className="text-brand-ink" />
              ) : members.isError ? (
                <ErrorBox error={members.error} />
              ) : (
                <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pt-1 pb-2" role="radiogroup" aria-label="Chi riguarda il post">
                  {members.data.map((m) => {
                    const on = target === m.user.id;
                    return (
                      <button
                        key={m.user.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setTarget(m.user.id)}
                        className="flex w-[5.25rem] shrink-0 flex-col items-center gap-1.5 rounded-2xl py-1 transition-transform duration-300 ease-spring active:scale-95"
                      >
                        <span className="relative block leading-none">
                          <Avatar
                            user={m.user}
                            size={68}
                            className={cx("ring-offset-2 ring-offset-card transition-shadow", on ? "ring-4 ring-brand" : "ring-0 opacity-80")}
                          />
                          {on && (
                            <span className="absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-full bg-brand text-white ring-2 ring-card">
                              <CheckIcon className="size-4" strokeWidth={3} />
                            </span>
                          )}
                        </span>
                        <span className={cx("w-full truncate text-center text-sm", on ? "font-bold text-brand-ink" : "font-semibold text-muted")}>
                          {m.user.id === me.id ? "Io" : m.user.displayName.split(" ")[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {touched && errors.target && <p className="px-1 text-sm font-semibold text-bad-ink">{errors.target}</p>}
              {target === me.id && <p className="px-1 text-sm text-muted">È su di te: non puoi votarlo, decideranno gli altri.</p>}

              <div className="mt-3 border-t border-line pt-4">
                <VoteInput big onChange={setVote} subject={selected ? (selected.user.id === me.id ? "te" : selected.user.displayName.split(" ")[0]) : undefined} />
              </div>
              {touched && !vote.ok && !vote.error && <p className="mt-2 text-center text-sm font-semibold text-bad-ink">{errors.vote}</p>}
            </div>
            <p className="mt-2 px-1 text-sm text-muted">
              {target === me.id ? "Decidono gli altri." : "È il tuo voto: gli altri votano in segreto."} La votazione resta aperta 24 ore o finché non votano tutti.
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
              <label
                className={cx(
                  "relative flex min-h-16 cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-2xl bg-card px-4 text-base font-semibold text-brand-ink transition active:scale-[.98]",
                  upload.isPending && "pointer-events-none",
                )}
              >
                {upload.isPending ? <Spinner className="size-5" /> : <CameraIcon className="size-5" />}
                {upload.isPending ? `Caricamento… ${Math.round(progress * 100)}%` : "Aggiungi una foto o un video"}
                {upload.isPending && <span className="absolute inset-x-0 bottom-0 h-1 bg-brand transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />}
                <input
                  type="file"
                  accept="image/*,video/mp4,video/quicktime,video/webm"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) upload.mutate(file, { onSuccess: setPhoto });
                  }}
                />
              </label>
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
