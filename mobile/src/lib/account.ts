import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UserSettings } from "@shared/schemas";
import type { UserPublic } from "@shared/types";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { del, get, patch, post, put } from "./api";
import { useAuth } from "./auth";
import type { PickedMedia } from "./capture";
import { postMultipart } from "./compose";

/** Nome visualizzato e descrizione (PATCH /api/me), come useUpdateMe della webapp. */
export function useUpdateProfile() {
  const { updateUser } = useAuth();
  return useMutation({
    // nome e descrizione insieme (dall'app 0.27.0, webapp 2.31.0)
    mutationFn: (input: { displayName: string; bio: string }) => patch<{ user: UserPublic; bio?: string }>("/me", input),
    onSuccess: ({ user }) => updateUser(user),
  });
}

/**
 * La foto profilo (POST /api/me/avatar), come useUploadAvatar della webapp: ritagliata al centro in un quadrato e
 * rimpicciolita a 512 sul telefono, JPEG all'85%, in multipart.
 */
export function useUploadAvatar() {
  const { updateUser } = useAuth();
  return useMutation({
    mutationFn: async (photo: PickedMedia) => {
      const side = Math.min(photo.width, photo.height);
      const ctx = ImageManipulator.manipulate(photo.uri);
      if (side > 0) ctx.crop({ originX: (photo.width - side) / 2, originY: (photo.height - side) / 2, width: side, height: side });
      ctx.resize({ width: Math.min(512, side || 512) });
      const image = await ctx.renderAsync();
      const saved = await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
      const form = new FormData();
      form.append("file", { uri: saved.uri, name: "foto.jpg", type: "image/jpeg" } as unknown as Blob);
      return postMultipart<{ user: UserPublic }>("/me/avatar", form);
    },
    onSuccess: ({ user }) => updateUser(user),
  });
}

export function useRemoveAvatar() {
  const { updateUser } = useAuth();
  return useMutation({
    mutationFn: () => del<{ user: UserPublic }>("/me/avatar"),
    onSuccess: ({ user }) => updateUser(user),
  });
}

/** Mentre si scrive il nuovo username: formato giusto e libero? (come useUsernameAvailable della webapp) */
export function useUsernameAvailable(username: string) {
  const u = username.trim();
  return useQuery({
    queryKey: ["username-available", u],
    queryFn: ({ signal }) => get<{ available: boolean; error?: string }>(`/me/username-available?u=${encodeURIComponent(u)}`, signal),
    enabled: u.length > 0,
    staleTime: 10_000,
  });
}

/** Cambia lo username, confermato con la password. */
export function useChangeUsername() {
  const { updateUser } = useAuth();
  return useMutation({
    mutationFn: (input: { username: string; password: string }) => post<{ user: UserPublic }>("/me/username", input),
    onSuccess: ({ user }) => updateUser(user),
  });
}

/**
 * Elimina l'account (dalla 0.10.0, POST /api/me/delete con la password, come la webapp 2.15.0).
 * Dopo, la sessione sul server non c'è più: si esce come con «Esci» (token dimenticato, cache svuotata).
 */
export function useDeleteAccount() {
  const { logout } = useAuth();
  return useMutation({
    mutationFn: (password: string) => post<{ ok: true }>("/me/delete", { password }),
    onSuccess: () => logout(),
  });
}

const settingsKey = ["me", "settings"] as const;

/** Quali notifiche ricevere (GET/PUT /api/me/settings): valgono su tutti i dispositivi. */
export function useSettings() {
  return useQuery({
    queryKey: settingsKey,
    queryFn: ({ signal }) => get<{ settings: UserSettings }>("/me/settings", signal).then((r) => r.settings),
  });
}

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: UserSettings) => put<{ settings: UserSettings }>("/me/settings", s).then((r) => r.settings),
    onMutate: (s) => {
      const prev = qc.getQueryData<UserSettings>(settingsKey);
      qc.setQueryData(settingsKey, s);
      return { prev };
    },
    onError: (_e, _s, ctx) => ctx?.prev && qc.setQueryData(settingsKey, ctx.prev),
    onSuccess: (s) => qc.setQueryData(settingsKey, s),
  });
}

/** Solo per chi amministra: per gli altri risponde 404 e la voce non compare. */
export function useIsAdmin() {
  return useQuery({
    queryKey: ["admin", "access"],
    queryFn: ({ signal }) => get("/admin/access", signal).then(() => true),
    retry: false,
    staleTime: 5 * 60_000,
  }).data === true;
}
