import type { Context } from "hono";
import { parseVersion } from "../../shared/version";
import type { AppUpdateInfo } from "../../shared/types";

/** Impostazioni dell'app mobile (dalla 2.36.0): stanno nelle `vars` di wrangler.jsonc, nessuna è segreta. */
export type AppConfigEnv = Env & {
  APP_MIN_VERSION?: string;
  APP_STORE_URL?: string;
  PLAY_STORE_URL?: string;
  APPLE_TEAM_ID?: string;
  ANDROID_CERT_SHA256?: string;
};

export const APP_ID = "it.auratracker.app";
const SITE_URL = "https://auratracker.it";

/** Versione minima dell'app e dove aggiornarla: finché l'indirizzo dello store manca si usa il sito. */
export function appUpdateInfo(env: Env): AppUpdateInfo {
  const e = env as AppConfigEnv;
  return {
    min: parseVersion(e.APP_MIN_VERSION) ? e.APP_MIN_VERSION!.trim() : "0.0.0",
    ios: e.APP_STORE_URL?.trim() || SITE_URL,
    android: e.PLAY_STORE_URL?.trim() || SITE_URL,
  };
}

/** «iOS 0.32.0» dagli header che l'app manda con ogni richiesta; null se la richiesta non viene dall'app. */
export function appVersionLabel(c: Context): string | null {
  if (c.req.header("x-aura-client") !== "app") return null;
  const version = c.req.header("x-aura-version")?.trim();
  const platform = { ios: "iOS", android: "Android" }[c.req.header("x-aura-platform") ?? ""];
  return platform && parseVersion(version) ? `${platform} ${version}` : null;
}

const APP_PATHS = ["/i/*", "/p/*", "/u/*"];
const list = (v: string | undefined) => (v ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/**
 * I due file con cui Apple e Google verificano che i link di auratracker.it possano aprire l'app (dalla 2.36.0).
 * Senza APPLE_TEAM_ID o ANDROID_CERT_SHA256 restano validi ma vuoti: i link si aprono nel browser.
 * Stanno fuori da /api, quindi li serve `fetch` prima di Hono (vedi run_worker_first in wrangler.jsonc).
 */
export function wellKnown(env: Env, path: string): Response | null {
  const e = env as AppConfigEnv;
  let body: unknown;
  if (path === "/.well-known/apple-app-site-association") {
    const appIDs = list(e.APPLE_TEAM_ID).map((team) => `${team}.${APP_ID}`);
    body = { applinks: { details: appIDs.length ? [{ appIDs, components: APP_PATHS.map((p) => ({ "/": p })) }] : [] } };
  } else if (path === "/.well-known/assetlinks.json") {
    const prints = list(e.ANDROID_CERT_SHA256);
    body = prints.length
      ? [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: APP_ID, sha256_cert_fingerprints: prints } }]
      : [];
  } else return null;
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
