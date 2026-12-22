import { configureHttp } from "@common/http";
import { Platform } from "react-native";
import { APP_VERSION } from "./changelog";
import { API_URL } from "./config";
import { getToken } from "./token";

/**
 * Il client dell'API è quello comune con la webapp (src/common/http.ts, dalla 0.28.0): qui solo come si presenta
 * l'app. X-Aura-Client: app (con versione e sistema, dalla 0.32.0) → login e registrazione restituiscono il token invece del cookie; niente cookie, solo il
 * token. Questo file lo importa _layout, quindi è configurato prima di ogni richiesta.
 */
configureHttp({
  baseUrl: API_URL,
  credentials: "omit",
  headers: () => {
    const token = getToken();
    const h: Record<string, string> = { "x-aura-client": "app", "x-aura-version": APP_VERSION, "x-aura-platform": Platform.OS };
    if (token) h.authorization = `Bearer ${token}`;
    return h;
  },
});

export { ApiError, del, get, onUnauthorized, patch, post, put, postWithProgress, uploadResult, uploadTarget } from "@common/http";
