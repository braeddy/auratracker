import * as WebBrowser from "expo-web-browser";
import { Keyboard } from "react-native";

/** L'informativa privacy sta nella webapp (pubblica, dalla 2.15.0): l'app la apre in un browser dentro l'app. */
export const PRIVACY_URL = "https://auratracker.it/privacy";

export function openPrivacy() {
  // la tastiera (per esempio del campo password) resterebbe sopra il foglio del browser
  Keyboard.dismiss();
  void WebBrowser.openBrowserAsync(PRIVACY_URL, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
}
