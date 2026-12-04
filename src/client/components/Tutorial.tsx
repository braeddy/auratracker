import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { formatFull } from "../../shared/aura";
import { useCurrentUser } from "../lib/currentUser";
import {
  TUTORIAL_OPEN_EVENT,
  clearTutorialPending,
  isTutorialPending,
} from "../lib/tutorial";
import { Avatar } from "./Avatar";
import {
  BellIcon,
  CloseIcon,
  ImageIcon,
  PlusIcon,
  SearchIcon,
  ShareIcon,
} from "./icons";
import { Button, buttonClass, cx } from "./ui";
import { Wordmark } from "./Wordmark";

/**
 * Tutorial a schede: si apre da solo la prima volta dopo la registrazione e si riapre da
 * «Modifica profilo» → «Come funziona». Le illustrazioni sono piccole schermate finte disegnate
 * con i componenti dell'app (niente immagini da scaricare: nitide, leggere e giuste anche col tema scuro).
 */

/** Va montato una volta sola, dentro l'area con l'utente collegato. */
export function TutorialHost() {
  const me = useCurrentUser();
  const [open, setOpen] = useState(() => isTutorialPending(me.id));
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(TUTORIAL_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(TUTORIAL_OPEN_EVENT, onOpen);
  }, []);
  const close = useCallback(() => {
    clearTutorialPending(me.id);
    setOpen(false);
  }, [me.id]);
  if (!open) return null;
  return <Tutorial firstName={me.displayName.split(" ")[0]!} onClose={close} />;
}

/* ───────────── Persone ed esempi finti ───────────── */

const giulia = { id: "demo-giulia", displayName: "Giulia", avatarUrl: null };
const luca = { id: "demo-luca", displayName: "Luca", avatarUrl: null };
const sara = { id: "demo-sara", displayName: "Sara", avatarUrl: null };
const marco = { id: "demo-marco", displayName: "Marco", avatarUrl: null };

function Signed({ value, className }: { value: bigint; className?: string }) {
  return (
    <span
      className={cx(
        "font-extrabold tabular-nums",
        value > 0n
          ? "text-up-ink"
          : value < 0n
            ? "text-down-ink"
            : "text-muted",
        className,
      )}
    >
      {formatFull(value, true)}
    </span>
  );
}

function Pill({ value, className }: { value: bigint; className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full px-2.5 py-1 text-sm font-extrabold tabular-nums shadow-sm",
        value > 0n
          ? "bg-up-soft text-up-ink"
          : value < 0n
            ? "bg-down-soft text-down-ink"
            : "bg-fill-strong text-muted",
        className,
      )}
    >
      {formatFull(value, true)}
    </span>
  );
}

/** Il riquadro colorato dove sta l'illustrazione. */
function Frame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cx(
        "relative grid h-64 place-items-center overflow-hidden rounded-3xl bg-brand-soft p-4 select-none",
        className,
      )}
    >
      {children}
    </div>
  );
}

const card = "rounded-2xl bg-card shadow-[0_8px_24px_-12px_rgb(0_0_0/0.35)]";

function WelcomeArt() {
  return (
    <Frame>
      <div className="flex flex-col items-center gap-3">
        <Wordmark className="text-[2.25rem]" />
        <div className={cx(card, "px-5 py-3 text-center")}>
          <p className="text-sm font-semibold text-muted">La tua aura</p>
          <p className="text-[2.5rem] leading-none font-extrabold tabular-nums">
            0
          </p>
        </div>
      </div>
      <Pill value={1000n} className="absolute top-6 left-5 -rotate-6" />
      <Pill value={-650n} className="absolute right-6 bottom-8 rotate-6" />
      <Pill value={150n} className="absolute top-10 right-7 rotate-3" />
      <span className="absolute bottom-7 left-8 text-[1.75rem]">✨</span>
    </Frame>
  );
}

function FriendsArt() {
  return (
    <Frame>
      <div className={cx(card, "w-full max-w-72 p-3")}>
        <div className="flex h-11 items-center gap-2 rounded-xl bg-fill px-3 text-base">
          <SearchIcon className="size-5 text-muted" />
          <span>@giulia</span>
          <span className="h-5 w-0.5 animate-pulse bg-brand" />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Avatar user={giulia} size={40} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Giulia</p>
            <p className="text-sm text-muted">@giulia</p>
          </div>
          <span className="rounded-full bg-brand px-3.5 py-2 text-sm font-semibold text-white">
            Aggiungi
          </span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Avatar user={luca} size={40} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Luca</p>
            <p className="text-sm text-muted">@luca</p>
          </div>
          <span className="rounded-full bg-fill px-3.5 py-2 text-sm font-semibold text-muted">
            Inviata
          </span>
        </div>
      </div>
    </Frame>
  );
}

function PostArt() {
  return (
    <Frame>
      <div className={cx(card, "w-full max-w-72 p-3")}>
        <p className="text-sm font-semibold text-muted">Su chi?</p>
        <div className="mt-1.5 flex gap-1.5">
          {[
            { u: null, label: "Io" },
            { u: giulia, label: "Giulia" },
            { u: luca, label: "Luca" },
          ].map(({ u, label }) => (
            <span
              key={label}
              className={cx(
                "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold",
                u === giulia ? "bg-brand text-white" : "bg-fill",
              )}
            >
              {u && <Avatar user={u} size={22} />}
              {label}
            </span>
          ))}
        </div>
        <p className="mt-3 rounded-xl bg-fill p-2.5 text-sm leading-snug">
          Ha cantato al karaoke e ha preso tutte le note alte 🎤
        </p>
        <div className="mt-2.5 flex items-center gap-2">
          <span className="grid size-10 place-items-center rounded-xl bg-fill text-muted">
            <ImageIcon className="size-5" />
          </span>
          <span className="text-sm text-muted">Foto o video, se vuoi</span>
        </div>
      </div>
      <span className="absolute right-4 bottom-4 grid size-14 place-items-center rounded-full bg-brand text-white shadow-lg">
        <PlusIcon className="size-7" strokeWidth={2.6} />
      </span>
    </Frame>
  );
}

function AuraArt() {
  const gifts = [
    { who: marco, aura: 1000n },
    { who: sara, aura: 800n },
    { who: luca, aura: -150n },
  ];
  const total = gifts.reduce((s, g) => s + g.aura, 0n);
  return (
    <Frame>
      <div className={cx(card, "w-full max-w-72 p-3")}>
        <div className="flex items-center gap-2.5">
          <Avatar user={giulia} size={36} />
          <p className="min-w-0 flex-1 text-sm">
            <span className="font-semibold">Marco</span>
            <span className="text-muted"> su </span>
            <span className="font-semibold">Giulia</span>
          </p>
          <Signed value={total} className="text-lg" />
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1">
          {gifts.map((g) => (
            <span
              key={g.who.id}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-ink/[.07] py-1 pr-2.5 pl-1 text-xs"
            >
              <Avatar user={g.who} size={24} />
              <span className="font-semibold">{g.who.displayName}</span>
              <Signed value={g.aura} />
            </span>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-sm font-bold tabular-nums">
          <span className="rounded-full bg-down-soft py-1.5 text-down-ink">
            −1K
          </span>
          <span className="rounded-full bg-down-soft py-1.5 text-down-ink">
            −100
          </span>
          <span className="rounded-full bg-up py-1.5 text-white ring-2 ring-up ring-offset-2 ring-offset-card">
            +100
          </span>
          <span className="rounded-full bg-up-soft py-1.5 text-up-ink">
            +1K
          </span>
        </div>
      </div>
    </Frame>
  );
}

const tiles = [
  { bg: "linear-gradient(135deg,#ff8a5b,#8f3fd1)", aura: 800n },
  { bg: null, aura: -300n, text: "Arrivo in 5 minuti…" },
  { bg: "linear-gradient(135deg,#22b07d,#e5d34a)", aura: 1000n },
  { bg: null, aura: 250n, text: "Cornetti per tutti" },
  { bg: "linear-gradient(135deg,#3b6fe0,#c9d6ff)", aura: -1000n },
  { bg: "linear-gradient(135deg,#f25c8a,#ffc46b)", aura: 120n },
];

function ProfileArt() {
  return (
    <Frame>
      <div className={cx(card, "mx-auto w-full max-w-56 p-2.5")}>
        <div className="flex items-center gap-3">
          <Avatar user={sara} size={36} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Sara</p>
            <Signed value={1870n} className="text-lg leading-tight" />
          </div>
        </div>
        <ul className="mt-2.5 grid grid-cols-3 gap-1">
          {tiles.map((t, i) => (
            <li
              key={i}
              className="relative aspect-square bg-fill"
              style={t.bg ? { backgroundImage: t.bg } : undefined}
            >
              {t.text && (
                <p className="p-1.5 text-[0.625rem] leading-tight font-medium">
                  {t.text}
                </p>
              )}
              <span
                className={cx(
                  "absolute bottom-1 left-1 rounded-full px-1.5 text-[0.625rem] font-extrabold tabular-nums",
                  t.aura > 0n
                    ? "bg-up-soft text-up-ink"
                    : "bg-down-soft text-down-ink",
                )}
              >
                {t.aura > 0n ? "+" : "−"}
                {(t.aura < 0n ? -t.aura : t.aura) >= 1000n
                  ? "1K"
                  : String(t.aura < 0n ? -t.aura : t.aura)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Frame>
  );
}

function RankingArt() {
  const podium = [
    { who: luca, place: "🥈", h: "h-16", aura: 9180n },
    { who: giulia, place: "🥇", h: "h-24", aura: 12450n },
    { who: sara, place: "🥉", h: "h-11", aura: 4020n },
  ];
  return (
    <Frame className="place-items-end">
      <div className="mx-auto flex w-full max-w-72 items-end justify-center gap-2">
        {podium.map((p) => (
          <div
            key={p.who.id}
            className="flex flex-1 flex-col items-center gap-1.5"
          >
            <Avatar
              user={p.who}
              size={p.place === "🥇" ? 52 : 42}
              className="ring-4 ring-card"
            />
            <span className="text-sm font-semibold">{p.who.displayName}</span>
            <Signed value={p.aura} className="text-sm" />
            <div
              className={cx(
                card,
                "grid w-full place-items-center rounded-b-none text-[1.5rem]",
                p.h,
              )}
            >
              {p.place}
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function AppArt() {
  return (
    <Frame>
      <div className="flex w-full max-w-72 flex-col gap-2.5">
        <div className={cx(card, "flex items-center gap-3 p-3")}>
          <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-fill">
            <BellIcon className="size-5" />
            <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-bad text-[0.6875rem] font-bold text-white">
              3
            </span>
          </span>
          <p className="min-w-0 flex-1 text-sm leading-snug">
            <span className="font-semibold">Marco</span> ha scritto un post su
            di te
          </p>
        </div>
        <div className={cx(card, "flex items-center gap-3 p-3")}>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-fill">
            <ShareIcon className="size-5" />
          </span>
          <p className="min-w-0 flex-1 text-sm leading-snug">
            Condividi →{" "}
            <span className="font-semibold">Aggiungi alla schermata Home</span>
          </p>
        </div>
      </div>
    </Frame>
  );
}

type Step = { art: ReactNode; title: string; text: ReactNode };

function steps(firstName: string): Step[] {
  return [
    {
      art: <WelcomeArt />,
      title: `Ciao, ${firstName}! 👋`,
      text: "Su AuraTracker gli amici si danno aura per quello che combinano: le cose epiche ne fanno guadagnare, quelle imbarazzanti ne fanno perdere. Si parte tutti da 0.",
    },
    {
      art: <FriendsArt />,
      title: "Aggiungi i tuoi amici",
      text: "In «Amici» cerchi le persone per nome o @username e mandi la richiesta. Quando accettano vedete i post l'uno dell'altra.",
    },
    {
      art: <PostArt />,
      title: "Racconta cosa è successo",
      text: "Tocca il «+», scegli l'amico (o «Io»), scrivi il fatto, aggiungi una foto o un video, o entrambi. Poi scegli quanta aura dargli.",
    },
    {
      art: <AuraArt />,
      title: "Dai aura ai post",
      text: "Sui post dei tuoi amici puoi aggiungere da −1.000 a +1.000 aura, una volta a testa: puoi cambiarla o toglierla quando vuoi. Su di te non puoi darne.",
    },
    {
      art: <ProfileArt />,
      title: "Il tuo profilo",
      text: "In «Profilo» trovi la tua aura, i post su di te e quelli che hai scritto, in una griglia. Nella scheda «Aura» c'è l'andamento con i tuoi record.",
    },
    {
      art: <RankingArt />,
      title: "La classifica",
      text: "In «Classifica» ci sei tu con tutti i tuoi amici, in ordine di aura, con il podio e l'andamento della settimana. Chi sale in cima?",
    },
    {
      art: <AppArt />,
      title: "Non perderti niente",
      text: "La campanella ti avvisa quando scrivono su di te o ti danno aura. Aggiungi AuraTracker alla schermata Home: si apre come un'app e può mandarti le notifiche.",
    },
  ];
}

function Tutorial({
  firstName,
  onClose,
}: {
  firstName: string;
  onClose: () => void;
}) {
  const list = steps(firstName);
  const [i, setI] = useState(0);
  const last = i === list.length - 1;
  const step = list[i]!;
  const next = useCallback(
    () => (last ? onClose() : setI((n) => n + 1)),
    [last, onClose],
  );
  const prev = useCallback(() => setI((n) => Math.max(0, n - 1)), []);
  const primary = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, next, prev]);

  useEffect(() => primary.current?.focus({ preventScroll: true }), [i]);

  return createPortal(
    <div className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-title"
        className="glass-strong animate-rise-in flex max-h-full w-full max-w-md flex-col overflow-y-auto rounded-[2rem] p-4"
        onTouchStart={(e) =>
          (touch.current = {
            x: e.touches[0]!.clientX,
            y: e.touches[0]!.clientY,
          })
        }
        onTouchEnd={(e) => {
          const t = touch.current;
          touch.current = null;
          if (!t) return;
          const dx = e.changedTouches[0]!.clientX - t.x;
          const dy = e.changedTouches[0]!.clientY - t.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5)
            (dx < 0 ? next : prev)();
        }}
      >
        <div className="mb-3 flex items-center justify-between">
          <p
            className="pl-1 text-sm font-semibold text-muted"
            aria-live="polite"
          >
            {i + 1} di {list.length}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi il tutorial"
            className="grid size-11 place-items-center rounded-full text-muted transition-transform duration-300 ease-spring hover:bg-fill active:scale-90"
          >
            <CloseIcon className="size-5" />
          </button>
        </div>

        <div key={i} className="animate-rise-in">
          {step.art}
          <h2
            id="tutorial-title"
            className="mt-5 px-1 text-[1.375rem] leading-tight font-extrabold tracking-[-0.02em]"
          >
            {step.title}
          </h2>
          <p className="mt-2 min-h-[6.5rem] px-1 text-base leading-relaxed text-muted">
            {step.text}
          </p>
        </div>

        <div
          className="mt-3 flex justify-center gap-1.5"
          role="tablist"
          aria-label="Schede del tutorial"
        >
          {list.map((s, n) => (
            <button
              key={s.title}
              type="button"
              role="tab"
              aria-selected={n === i}
              aria-label={`Scheda ${n + 1}: ${s.title}`}
              onClick={() => setI(n)}
              className="grid h-6 place-items-center px-0.5"
            >
              <span
                className={cx(
                  "block h-2 rounded-full transition-all duration-300 ease-spring",
                  n === i ? "w-6 bg-brand" : "w-2 bg-ink/20",
                )}
              />
            </button>
          ))}
        </div>

        <div className="mt-4 flex gap-2">
          {i > 0 ? (
            <Button variant="secondary" className="flex-1" onClick={prev}>
              Indietro
            </Button>
          ) : (
            <Button variant="secondary" className="flex-1" onClick={onClose}>
              Salta
            </Button>
          )}
          <button
            ref={primary}
            type="button"
            className={cx(buttonClass("primary"), "flex-1")}
            onClick={next}
          >
            {last ? "Inizia" : "Avanti"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
