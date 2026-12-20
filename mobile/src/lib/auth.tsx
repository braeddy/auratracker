import { useQueryClient } from "@tanstack/react-query";
import type { LoginInput, RegisterInput } from "@shared/schemas";
import type { UserPublic } from "@shared/types";
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { ApiError, get, onUnauthorized, post } from "./api";
import { forgetPushToken } from "./push";
import { clearToken, loadToken, saveToken } from "./token";
import { markTutorialPending } from "@common/tutorial";
import { markAnnouncementSeen } from "@common/announcement";

type Status = "loading" | "signedOut" | "signedIn";

interface AuthValue {
  status: Status;
  user: UserPublic | null;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  /** Il tuo utente è cambiato (nome, foto, username): aggiorna ovunque. */
  updateUser: (user: UserPublic) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const value = use(AuthContext);
  if (!value) throw new Error("useAuth fuori da AuthProvider");
  return value;
}

/** L'utente attuale (solo nelle schermate dopo l'accesso). */
export function useCurrentUser(): UserPublic {
  const { user } = useAuth();
  if (!user) throw new Error("Nessun utente");
  return user;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<UserPublic | null>(null);

  // All'avvio: token dal portachiavi e controllo con /me. Senza rete resta dentro (ritenta dopo).
  useEffect(() => {
    let alive = true;
    (async () => {
      const token = await loadToken();
      if (!token) {
        if (alive) setStatus("signedOut");
        return;
      }
      try {
        const me = await get<{ user: UserPublic }>("/me");
        if (!alive) return;
        setUser(me.user);
        setStatus("signedIn");
      } catch (err) {
        if (!alive) return;
        if (err instanceof ApiError && err.status === 401) {
          await clearToken();
          setStatus("signedOut");
        } else {
          // Rete assente: l'utente resta dentro con quel che si sa; le schermate mostrano l'errore.
          setUser({ id: "", username: "", displayName: "", avatarUrl: null });
          setStatus("signedIn");
          get<{ user: UserPublic }>("/me").then((r) => alive && setUser(r.user), () => undefined);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Un 401 su qualsiasi richiesta (sessione scaduta o tolta) fa uscire.
  useEffect(
    () =>
      onUnauthorized(() => {
        void clearToken();
        forgetPushToken();
        qc.clear();
        setUser(null);
        setStatus("signedOut");
      }),
    [qc],
  );

  async function enter(res: { user: UserPublic; token: string }) {
    await saveToken(res.token);
    qc.clear();
    setUser(res.user);
    setStatus("signedIn");
  }

  const value: AuthValue = {
    status,
    user,
    updateUser: (u) => {
      setUser(u);
      // nome e foto compaiono in feed, amici, profili e classifica: si ricarica il resto
      void qc.invalidateQueries();
    },
    login: async (input) => enter(await post<{ user: UserPublic; token: string }>("/auth/login", input)),
    register: async (input) => {
      const res = await post<{ user: UserPublic; token: string }>("/auth/register", input);
      // il tutorial si apre da solo la prima volta (solo su questo telefono), come nella webapp
      markTutorialPending(res.user.id);
      // e l'annuncio delle novità non serve: il tutorial le racconta già
      markAnnouncementSeen();
      await enter(res);
    },
    logout: async () => {
      // Cancella la sessione anche sul server; se non c'è rete il token si dimentica lo stesso.
      // Il server toglie anche il token delle notifiche di questo telefono (è legato alla sessione).
      await post("/auth/logout").catch(() => undefined);
      forgetPushToken();
      await clearToken();
      qc.clear();
      setUser(null);
      setStatus("signedOut");
    },
  };

  return <AuthContext value={value}>{children}</AuthContext>;
}
