/**
 * Indirizzo del server. In produzione https://auratracker.it; in sviluppo si può puntare al worker
 * locale con EXPO_PUBLIC_API_URL (per esempio http://192.168.1.20:5173: il telefono non vede 127.0.0.1).
 */
export const SERVER_URL = (process.env.EXPO_PUBLIC_API_URL ?? "https://auratracker.it").replace(/\/+$/, "");
export const API_URL = `${SERVER_URL}/api`;

/** Indirizzo completo di un file restituito dall'API (avatar, foto: "/api/files/…"). */
export function fileUrl(path: string): string {
  return path.startsWith("http") ? path : `${SERVER_URL}${path}`;
}
