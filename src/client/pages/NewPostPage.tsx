import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { LIMITS } from "../../shared/schemas";
import { useMembers } from "../api/groups";
import { useCreatePost } from "../api/posts";
import { MAX_VIDEO_MB, useUploadPostMedia, type UploadedMedia } from "../api/uploads";
import { Avatar } from "../components/Avatar";
import { CameraIcon, CloseIcon } from "../components/icons";
import { ErrorBox, Page, Section, Spinner, TopBar, chipClass, cx, inputClass } from "../components/ui";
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
          <Section title="Chi riguarda?">
            {members.isPending ? (
              <Spinner className="text-brand-ink" />
            ) : members.isError ? (
              <ErrorBox error={members.error} />
            ) : (
              <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 py-0.5" role="radiogroup" aria-label="Membro interessato">
                {members.data.map((m) => (
                  <button
                    key={m.user.id}
                    type="button"
                    role="radio"
                    aria-checked={target === m.user.id}
                    onClick={() => setTarget(m.user.id)}
                    className={cx(chipClass(target === m.user.id), "pl-1.5")}
                  >
                    <Avatar user={m.user} size={32} />
                    {m.user.id === me.id ? "Io" : m.user.displayName.split(" ")[0]}
                  </button>
                ))}
              </div>
            )}
            {touched && errors.target && <p className="mt-2 px-1 text-sm font-semibold text-bad-ink">{errors.target}</p>}
            {target === me.id && <p className="mt-2 px-1 text-sm text-muted">È su di te: non puoi votarlo, decideranno gli altri.</p>}
          </Section>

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

          <Section title={target === me.id ? "Quanta aura proponi?" : "Il tuo voto"}>
            <div className="rounded-2xl bg-card p-4">
              <VoteInput onChange={setVote} />
            </div>
            {touched && !vote.ok && !vote.error && <p className="mt-2 px-1 text-sm font-semibold text-bad-ink">{errors.vote}</p>}
            <p className="mt-2 px-1 text-sm text-muted">La votazione resta aperta 24 ore o finché non votano tutti.</p>
          </Section>

          {create.error && <ErrorBox error={create.error} />}
        </form>
      </Page>
    </>
  );
}
