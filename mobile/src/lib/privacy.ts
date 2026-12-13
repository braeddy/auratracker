import * as WebBrowser from "expo-web-browser";
import { Keyboard } from "react-native";

/** L'informativa privacy sta nella webapp (pubblica, dalla 2.15.0): l'app la apre in un browser dentro l'app. */
export const PRIVACY_URL = "https://auratracker.it/privacy";

/** I termini d'uso (dalla 0.11.0), anche loro nella webapp. */
export const TERMS_URL = "https://auratracker.it/termini";

/** Aiuto e contatti (dalla 0.21.0), la stessa pagina che App Store Connect ha come «URL di supporto». */
export const SUPPORT_URL = "https://auratracker.it/supporto";

function openPage(url: string) {
  // la tastiera (per esempio del campo password) resterebbe sopra il foglio del browser
  Keyboard.dismiss();
  void WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
}

export const openPrivacy = () => openPage(PRIVACY_URL);
export const openTerms = () => openPage(TERMS_URL);
export const openSupport = () => openPage(SUPPORT_URL);
