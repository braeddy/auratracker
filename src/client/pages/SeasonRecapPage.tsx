import { useEffect, useRef, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { compareAura, formatFull } from "../../shared/aura";
import { TIER_RULES, tierInfo } from "../../shared/seasons";
import type { RecapPost, SeasonRecap } from "../../shared/types";
import { useMarkRecapSeen, useSeasonRecap } from "../../common/seasons";
import { AuraChart } from "../components/AuraChart";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { heroNumberClass } from "../components/Hero";
import { ShareIcon } from "../components/icons";
import { Story, type StorySlide } from "../components/Story";
import { Button, ErrorBox, FullScreenSpinner, Page, TopBar, cx } from "../components/ui";
import { useInviteUrl } from "../../common/invites";
import { useCurrentUser } from "../lib/currentUser";
import { shareOrCopy } from "../lib/share";
import { useToast } from "../lib/toast";
import { UserName } from "../components/Badges";

/** «2026-12-24» → «24 dicembre» (il giorno è già in ora italiana). */
function dayLabel(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString("it-IT", { day: "numeric", month: "long", timeZone: "UTC" });
}

type Slide = StorySlide;

function Kicker({ children }: { children: ReactNode }) {
  return <p className="text-base font-semibold text-white/75">{children}</p>;
}

function Big({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cx("mt-2 text-[2rem] leading-tight font-extrabold tracking-[-0.02em] text-white", className)}>{children}</h2>;
}

function PostSlide({ title, post, good }: { title: string; post: RecapPost; good: boolean }) {
  return (
    <>
      <Kicker>{title}</Kicker>
      <AuraNumber value={post.delta} signed colored className={cx(heroNumberClass, "mt-2")} />
      <Link to={`/p/${post.postId}`} className="mt-6 block overflow-hidden rounded-2xl bg-white/10" onClick={(e) => e.stopPropagation()}>
        {post.imageUrl && <img src={post.imageUrl} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />}
        <p className="p-4 text-base text-white/90">{post.preview ?? (good ? "Un post che non c'è più, ma l'aura è rimasta." : "Un post che non c'è più (per fortuna).")}</p>
      </Link>
    </>
  );
}

/** Le schermate del bilancio, saltando quelle senza dati. */
function buildSlides(r: SeasonRecap): Slide[] {
  const tier = r.tier ? tierInfo(r.tier) : null;
  const positive = compareAura(r.aura, "0") >= 0;
  const slides: Slide[] = [
    {
      key: "intro",
      body: (
        <div className="text-center">
          <p className="text-[5rem] leading-none" aria-hidden>
            {r.season.emoji}
          </p>
          <Big className="text-[2.25rem]">{r.season.name} è finita</Big>
          <p className="mt-3 text-lg text-white/80">Vediamo com'è andata la tua stagione.</p>
        </div>
      ),
    },
    {
      key: "aura",
      body: (
        <>
          <Kicker>Hai chiuso la stagione con</Kicker>
          <AuraNumber value={r.aura} signed colored full className={cx(heroNumberClass, "mt-2 break-all")} />
          <p className="mt-2 text-lg text-white/80">di aura{positive ? "." : ". Succede."}</p>
          {tier ? (
            <div className="mt-8 flex items-center gap-4 rounded-2xl bg-white/10 p-4">
              <span className="text-[3rem] leading-none" aria-hidden>
                {tier.emoji}
              </span>
              <span>
                <span className="block text-sm text-white/75">La tua fascia</span>
                <span className="block text-[1.5rem] font-extrabold" style={{ color: tier.color === "#a1a1aa" ? "#d4d4d8" : tier.color }}>
                  {tier.label}
                </span>
                <span className="block text-sm text-white/75">
                  {r.tier === "cursed" ? "Il trofeo resta nel profilo. Anche questo." : "Trofeo nel profilo e cornice intorno alla foto."}
                </span>
              </span>
            </div>
          ) : (
            <p className="mt-8 text-base text-white/75">
              Niente fascia stavolta: {TIER_RULES} di chi ha giocato.
            </p>
          )}
        </>
      ),
    },
  ];
  if (r.friendsCount > 1) {
    const first = r.friendsRank === 1;
    const last = r.friendsRank === r.friendsCount;
    slides.push({
      key: "rank",
      body: (
        <>
          <Kicker>Il tuo posto tra te e i tuoi amici</Kicker>
          <p className={cx(heroNumberClass, "mt-2 text-white")}>{r.friendsRank}°</p>
          <p className="mt-2 text-lg text-white/80">
            su {r.friendsCount}. {first ? "👑 Il migliore di tutti." : last ? "💀 Ultimo. Si riparte da zero, per fortuna." : r.friendsRank <= 3 ? "Sul podio!" : ""}
          </p>
          <p className="mt-6 text-sm text-white/60">Questo lo vedi solo tu.</p>
        </>
      ),
    });
  }
  if (r.moves > 0) {
    slides.push({
      key: "andamento",
      body: (
        <>
          <Kicker>La tua aura si è mossa</Kicker>
          <Big>{r.moves.toLocaleString("it-IT")} {r.moves === 1 ? "volta" : "volte"}</Big>
          <div className="mt-5 rounded-2xl bg-card p-3 text-ink">
            <AuraChart points={r.history} caption="nella stagione" />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-white/10 p-3">
              <p className="text-sm text-white/75">🚀 Il punto più alto</p>
              <AuraNumber value={r.peak} signed colored className="text-[1.375rem] font-extrabold" />
            </div>
            <div className="rounded-2xl bg-white/10 p-3">
              <p className="text-sm text-white/75">🕳️ Il punto più basso</p>
              <AuraNumber value={r.low} signed colored className="text-[1.375rem] font-extrabold" />
            </div>
          </div>
        </>
      ),
    });
  }
  if (r.bestPost && compareAura(r.bestPost.delta, "0") > 0) {
    slides.push({ key: "best", body: <PostSlide title="Il tuo momento migliore" post={r.bestPost} good /> });
  }
  if (r.worstPost && compareAura(r.worstPost.delta, "0") < 0) {
    slides.push({ key: "worst", body: <PostSlide title="Il momento da dimenticare" post={r.worstPost} good={false} /> });
  }
  if (r.topGiver || r.topReceiver) {
    slides.push({
      key: "persone",
      body: (
        <>
          <Kicker>Le persone della tua stagione</Kicker>
          <div className="mt-6 space-y-3">
            {r.topGiver && (
              <Link to={`/u/${r.topGiver.user.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-3 rounded-2xl bg-white/10 p-4">
                <Avatar user={r.topGiver.user} size={52} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-white/75">Ti ha dato più aura</span>
                  <span className="block truncate text-lg font-bold text-white"><UserName user={r.topGiver.user} onDark /></span>
                </span>
                <AuraNumber value={r.topGiver.total} signed colored compact className="text-lg font-extrabold" />
              </Link>
            )}
            {r.topReceiver && (
              <Link to={`/u/${r.topReceiver.user.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-3 rounded-2xl bg-white/10 p-4">
                <Avatar user={r.topReceiver.user} size={52} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-white/75">Hai dato più aura a</span>
                  <span className="block truncate text-lg font-bold text-white"><UserName user={r.topReceiver.user} onDark /></span>
                </span>
                <AuraNumber value={r.topReceiver.total} signed colored compact className="text-lg font-extrabold" />
              </Link>
            )}
          </div>
          {r.given !== "0" && (
            <p className="mt-5 text-base text-white/80">
              In tutto hai dato <AuraNumber value={r.given} signed colored compact className="font-bold" /> di aura agli altri.
            </p>
          )}
        </>
      ),
    });
  }
  if (r.bestDay || r.postsAbout > 0 || r.postsWritten > 0) {
    slides.push({
      key: "numeri",
      body: (
        <>
          <Kicker>In numeri</Kicker>
          <div className="mt-6 space-y-3">
            {r.bestDay && (
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="text-sm text-white/75">📅 Il tuo giorno migliore</p>
                <p className="text-[1.375rem] font-extrabold text-white">{dayLabel(r.bestDay.date)}</p>
                <AuraNumber value={r.bestDay.delta} signed colored className="text-base font-bold" />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="text-[1.75rem] leading-none font-extrabold text-white tabular-nums">{r.postsAbout}</p>
                <p className="mt-1 text-sm text-white/75">post su di te</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="text-[1.75rem] leading-none font-extrabold text-white tabular-nums">{r.postsWritten}</p>
                <p className="mt-1 text-sm text-white/75">fatti da te</p>
              </div>
            </div>
          </div>
        </>
      ),
    });
  }
  return slides;
}

/**
 * /stagione/:id — il bilancio di fine stagione (dalla 2.27.0), a schermate come le storie (`Story`): tocca a destra per
 * andare avanti, a sinistra per tornare indietro. Aprirlo toglie il banner dalla Home. Lo vede solo chi l'ha ricevuto.
 */
export function SeasonRecapPage() {
  const { id = "" } = useParams();
  const recap = useSeasonRecap(id);
  const inviteUrl = useInviteUrl(useCurrentUser().id);
  const seen = useMarkRecapSeen();
  const navigate = useNavigate();
  const toast = useToast();
  const marked = useRef(false);

  useEffect(() => {
    if (recap.data && !marked.current) {
      marked.current = true;
      seen.mutate(recap.data.season.id);
    }
  }, [recap.data, seen]);

  const slides = recap.data ? buildSlides(recap.data) : [];
  const close = () => navigate("/");

  if (recap.isPending) return <FullScreenSpinner />;
  if (recap.isError)
    return (
      <>
        <TopBar title="Stagione" back="/" />
        <Page>
          <ErrorBox error={recap.error} />
        </Page>
      </>
    );

  const r = recap.data;
  const tier = r.tier ? tierInfo(r.tier) : null;
  const share = async () => {
    const parts = [`${r.season.emoji} ${r.season.name} su AuraTracker: ho chiuso con ${formatFull(r.aura, true)} di aura`];
    if (r.friendsCount > 1) parts.push(`${r.friendsRank}° tra ${r.friendsCount} amici`);
    if (tier) parts.push(`fascia ${tier.emoji} ${tier.label}`);
    const res = await shareOrCopy({ title: r.season.name, text: `${parts.join(", ")}.`, url: inviteUrl });
    if (res === "copied") toast({ message: "Link copiato." });
  };

  const summary: Slide = {
    key: "fine",
    body: (
      <div className="text-center">
        <p className="text-[4rem] leading-none" aria-hidden>
          {tier?.emoji ?? r.season.emoji}
        </p>
        <Big>{r.season.name}</Big>
        <AuraNumber value={r.aura} signed colored full className="mt-3 block text-[2.25rem] font-extrabold break-all" />
        {tier && <p className="mt-1 text-lg font-bold text-white">{tier.label}</p>}
        {r.friendsCount > 1 && (
          <p className="mt-1 text-base text-white/80">
            {r.friendsRank}° tra {r.friendsCount} amici
          </p>
        )}
        <p className="mt-6 text-base text-white/80">La nuova stagione è già cominciata: tutti ripartono da zero.</p>
        <div className="mt-8 grid gap-2" onClick={(e) => e.stopPropagation()}>
          <Button onClick={() => void share()}>
            <ShareIcon className="size-5" />
            Condividi
          </Button>
          <button type="button" onClick={close} className="min-h-12 rounded-full bg-white/12 px-5 font-semibold text-white transition-transform duration-300 ease-spring active:scale-[.97]">
            Torna alla Home
          </button>
        </div>
      </div>
    ),
  };
  return (
    <Story
      slides={[...slides, summary]}
      label={`${r.season.emoji} ${r.season.name}`}
      ariaLabel={`Bilancio di ${r.season.name}`}
      closeLabel="Chiudi il bilancio"
      onClose={close}
    />
  );
}
