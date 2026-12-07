import * as SecureStore from "expo-secure-store";

/**
 * Il token di sessione sta nel portachiavi (Keychain su iOS, Keystore su Android), mai in chiaro.
 * In memoria ne teniamo una copia per non leggere il portachiavi a ogni richiesta.
 */
const KEY = "aura.session-token";
let current: string | null = null;

export function getToken(): string | null {
  return current;
}

export async function loadToken(): Promise<string | null> {
  try {
    current = await SecureStore.getItemAsync(KEY);
  } catch {
    current = null;
  }
  return current;
}

export async function saveToken(token: string): Promise<void> {
  current = token;
  await SecureStore.setItemAsync(KEY, token);
}

export async function clearToken(): Promise<void> {
  current = null;
  await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
}
