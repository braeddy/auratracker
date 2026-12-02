import { useEffect, useState } from "react";
import { isIOS, isStandalone } from "../pwa";
import { CloseIcon, ShareIcon } from "./icons";
import { Button } from "./ui";

const DISMISS_KEY = "aura:install-dismissed";
const DISMISS_DAYS = 14;

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function recentlyDismissed() {
  const t = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
  return Date.now() - t < DISMISS_DAYS * 24 * 60 * 60 * 1000;
}

/** Banner "Aggiungi alla Home": su iOS spiega i passaggi, su Android/Chrome usa il prompt nativo. */
export function InstallBanner() {
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(() => !isStandalone() && !recentlyDismissed() && isIOS());

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
      if (!recentlyDismissed()) setVisible(true);
    };
    const onInstalled = () => setVisible(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!visible) return null;
  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setVisible(false);
  };

  return (
    <div
      className="fixed inset-x-3 bottom-[calc(64px+var(--tabbar-bottom)+.75rem)] z-30 mx-auto max-w-md animate-pop-in lg:right-6 lg:bottom-6 lg:left-auto lg:w-96"
      role="dialog"
      aria-label="Installa l'app"
    >
      <div className="glass-strong relative flex items-start gap-3 rounded-3xl p-4 pr-12">
        <img src="/icons/icon-192.png" alt="" className="size-12 shrink-0 rounded-[0.75rem]" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">Aggiungi AuraTracker alla Home</p>
          {prompt ? (
            <>
              <p className="mt-0.5 text-muted">Si apre a schermo intero, come un'app.</p>
              <Button
                size="sm"
                className="mt-3"
                onClick={async () => {
                  await prompt.prompt();
                  await prompt.userChoice;
                  setPrompt(null);
                  setVisible(false);
                }}
              >
                Installa
              </Button>
            </>
          ) : (
            <p className="mt-0.5 leading-snug text-muted">
              In Safari tocca <ShareIcon className="inline size-[1.1em] -translate-y-0.5 text-brand-ink" /> <b className="text-ink">Condividi</b>, poi{" "}
              <b className="text-ink">«Aggiungi alla schermata Home»</b>.
            </p>
          )}
        </div>
        <button onClick={dismiss} aria-label="Chiudi" className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-muted active:bg-ink/[.07]">
          <CloseIcon className="size-5" />
        </button>
      </div>
    </div>
  );
}
