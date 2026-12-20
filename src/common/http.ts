import type { ApiErrorBody } from "../shared/types";

/**
 * Le richieste all'API, uguali per la webapp e per l'app (dalla 2.32.0). Cambia solo come ci si presenta al server:
 * la webapp usa il cookie (stessa origine, indirizzo `/api`), l'app il token e l'indirizzo completo. L'app chiama
 * `configureHttp` all'avvio (mobile/src/lib/api.ts); la webapp tiene i valori di partenza.
 */
export interface HttpConfig {
  /** Indirizzo dell'API senza la barra finale: "/api" nella webapp, "https://auratracker.it/api" nell'app. */
  baseUrl: string;
  credentials: RequestCredentials;
  /** Intestazioni aggiunte a ogni richiesta (l'app: token e `x-aura-client`). */
  headers: () => Record<string, string>;
}

let config: HttpConfig = { baseUrl: "/api", credentials: "same-origin", headers: () => ({}) };

export function configureHttp(next: Partial<HttpConfig>) {
  config = { ...config, ...next };
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

type Listener = () => void;
const unauthorizedListeners = new Set<Listener>();
/** Chiamato quando una richiesta riceve 401 (sessione scaduta o tolta). */
export function onUnauthorized(fn: Listener) {
  unauthorizedListeners.add(fn);
  return () => {
    unauthorizedListeners.delete(fn);
  };
}

const NETWORK_ERROR = "Nessuna connessione. Controlla la rete e riprova.";
const UPLOAD_NETWORK_ERROR = "Connessione persa durante il caricamento. Riprova.";

function parse(text: string): unknown {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null; // risposta non JSON
  }
}

function errorFrom(status: number, data: unknown, path: string, fallback: string): ApiError {
  const err = (data as ApiErrorBody | null)?.error;
  if (status === 401 && !path.startsWith("/auth/")) unauthorizedListeners.forEach((fn) => fn());
  return new ApiError(status, err?.code ?? "HTTP", err?.message ?? fallback, err?.fields);
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers: Record<string, string> = { accept: "application/json", ...config.headers() };
  if (init.body !== undefined && !isForm) headers["content-type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${config.baseUrl}${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : isForm ? (init.body as FormData) : JSON.stringify(init.body),
      credentials: config.credentials,
      signal: init.signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError(0, "NETWORK", NETWORK_ERROR);
  }
  const data = parse(await res.text());
  if (!res.ok) throw errorFrom(res.status, data, path, "Si è verificato un errore. Riprova.");
  return data as T;
}

export const get = <T>(path: string, signal?: AbortSignal) => api<T>(path, { signal });
export const post = <T>(path: string, body: unknown = {}) => api<T>(path, { method: "POST", body });
export const put = <T>(path: string, body: unknown = {}) => api<T>(path, { method: "PUT", body });
export const patch = <T>(path: string, body: unknown = {}) => api<T>(path, { method: "PATCH", body });
export const del = <T>(path: string, body?: unknown) => api<T>(path, { method: "DELETE", body });

/**
 * POST con l'avanzamento del caricamento (0…1): fetch non lo dà, XMLHttpRequest sì. Nell'app serve anche perché
 * `fetch` di React Native con un file nel FormData sul simulatore falliva come errore di rete.
 * `contentType` per un corpo grezzo (un video); null per un FormData (il confine lo mette il sistema).
 */
export function postWithProgress<T>(path: string, body: Blob | FormData, contentType: string | null, onProgress?: (p: number) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${config.baseUrl}${path}`);
    xhr.withCredentials = config.credentials === "include";
    for (const [k, v] of Object.entries({ accept: "application/json", ...config.headers() })) xhr.setRequestHeader(k, v);
    if (contentType) xhr.setRequestHeader("content-type", contentType);
    if (onProgress) xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () => reject(new ApiError(0, "NETWORK", UPLOAD_NETWORK_ERROR));
    xhr.onload = () => {
      const data = parse(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300 && data) resolve(data as T);
      else reject(errorFrom(xhr.status, data, path, "Caricamento non riuscito. Riprova."));
    };
    xhr.send(body);
  });
}

/** Per i caricamenti fatti con altri strumenti (il video dell'app, letto dal disco): indirizzo e intestazioni giusti. */
export function uploadTarget(path: string) {
  return { url: `${config.baseUrl}${path}`, headers: { accept: "application/json", ...config.headers() } };
}

/** La risposta di un caricamento fatto fuori da `api` (stessi errori e stessi messaggi). */
export function uploadResult<T>(status: number, text: string, path: string): T {
  const data = parse(text);
  if (status >= 200 && status < 300 && data) return data as T;
  throw errorFrom(status, data, path, "Caricamento non riuscito. Riprova.");
}

export { UPLOAD_NETWORK_ERROR };
