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
    <div className="animate-rise fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg px-3" role="dialog" aria-label="Installa l'app">
      <div className="relative flex items-start gap-3 rounded-3xl bg-ink-800/95 p-4 shadow-2xl ring-1 ring-aura-500/40 backdrop-blur">
        <img src="/icons/icon-192.png" alt="" className="size-12 shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1 pr-6 text-sm">
          <p className="font-black">Aggiungi AuraTracker alla Home</p>
          {prompt ? (
            <>
              <p className="mt-0.5 text-ink-300">Aprila come un'app vera, a schermo intero.</p>
              <Button
                className="mt-3 min-h-10 px-4 text-sm"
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
            <p className="mt-0.5 leading-relaxed text-ink-300">
              In Safari tocca <ShareIcon className="inline size-4 -translate-y-0.5 text-aura-300" /> <b>Condividi</b>, poi{" "}
              <b>«Aggiungi alla schermata Home»</b>.
            </p>
          )}
        </div>
        <button onClick={dismiss} aria-label="Chiudi" className="absolute top-2 right-2 p-2 text-ink-400 hover:text-ink-100">
          <CloseIcon className="size-4" />
        </button>
      </div>
    </div>
  );
}
