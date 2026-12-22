import { configureClientErrors, reportClientError } from "../../common/client-errors";

/** «iPhone · Safari» e simili: basta per capire dove succede, senza mandare l'intero user agent. */
function browserName(ua: string): string {
  const system = /iPhone|iPad/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "altro";
  const browser = /Edg/.test(ua) ? "Edge" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "";
  return browser ? `${system} ${browser}` : system;
}

/** Gli errori non previsti del sito arrivano al team (dalla 2.36.0). Quelli di React li manda ErrorPage. */
export function watchErrors() {
  configureClientErrors({
    source: "sito",
    version: __APP_VERSION__,
    platform: browserName(navigator.userAgent),
    screen: () => window.location.pathname,
    enabled: true,
  });
  window.addEventListener("error", (e) => reportClientError(e.error));
  window.addEventListener("unhandledrejection", (e) => reportClientError(e.reason));
}
