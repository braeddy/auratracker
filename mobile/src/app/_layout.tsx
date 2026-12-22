import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { AppState, View, useColorScheme } from "react-native";
import { CrashScreen, UpdateScreen, useRequiredUpdate } from "@/components/fallback-screens";
import { PushHost } from "@/components/push-host";
import { ToastHost } from "@/components/toast";
import { TutorialHost } from "@/components/tutorial";
import { ApiError } from "@/lib/api";
import "@/lib/storage";
import { AuthProvider, useAuth } from "@/lib/auth";
import { takePendingInvite } from "@/lib/pending-invite";
import { setErrorScreen, watchErrors } from "@/lib/errors";
import { brand, useColors, useWall } from "@/theme/colors";

SplashScreen.preventAutoHideAsync();
watchErrors();

/** Errore nel disegno di una schermata qualsiasi (dalla 0.32.0): expo-router mostra questa al posto dell'app. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <CrashScreen error={error} retry={() => void retry()} />;
}

// Dalla 0.18.0: TanStack Query sa quando l'app è in primo piano. In background il polling si ferma
// (prima continuava a leggere dal database a vuoto) e al ritorno i dati vecchi si aggiornano subito.
focusManager.setEventListener((setFocused) => {
  const sub = AppState.addEventListener("change", (s) => setFocused(s === "active"));
  return () => sub.remove();
});

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        // Gli errori dell'API (404, 403…) non si ritentano; quelli di rete sì, due volte.
        retry: (count, err) => (err instanceof ApiError && err.status > 0 ? false : count < 2),
      },
    },
  });
}

function RootStack() {
  const { status, user } = useAuth();
  const scheme = useColorScheme();
  const c = useColors();
  const wall = useWall();
  const update = useRequiredUpdate();
  const path = usePathname();

  useEffect(() => setErrorScreen(path), [path]);

  useEffect(() => {
    if (status !== "loading") SplashScreen.hideAsync();
  }, [status]);

  // Un invito aperto prima dell'accesso (dalla 0.32.0) si riapre appena sei dentro.
  useEffect(() => {
    if (status !== "signedIn") return;
    const code = takePendingInvite();
    if (code) router.push({ pathname: "/i/[code]", params: { code } });
  }, [status]);

  if (status === "loading") return null;
  // Versione sotto il minimo del server: solo «Aggiorna l'app».
  if (update) return <UpdateScreen info={update} />;
  const signedIn = status === "signedIn";
  const theme = scheme === "dark" ? DarkTheme : DefaultTheme;
  // Lo sfondo con le macchie di colore della webapp sta dietro a tutto: le schermate sono trasparenti.
  return (
    <View style={[{ flex: 1 }, wall]}>
    <StatusBar style={scheme === "dark" ? "light" : "dark"} />
    <ThemeProvider value={{ ...theme, colors: { ...theme.colors, primary: brand.hex, background: "transparent", card: c.card, text: c.ink } }}>
      {/* la barra di stato la decidono le schermate native: con il tema scelto nell'app (non quello del telefono)
          il componente StatusBar da solo non bastava e l'ora restava scura sullo sfondo scuro */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" }, statusBarStyle: scheme === "dark" ? "light" : "dark" }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          {/* la pagina del post si apre sopra le schede (si torna indietro anche scorrendo dal bordo) */}
          <Stack.Screen name="p/[id]" />
          {/* il profilo di un'altra persona, anche lui sopra le schede */}
          <Stack.Screen name="u/[id]" />
          {/* bilancio di fine stagione (dall'app 0.23.0): a tutto schermo, come le storie */}
          <Stack.Screen name="stagione/[id]" options={{ presentation: "fullScreenModal", animation: "fade_from_bottom", statusBarStyle: "light" }} />
          {/* le notifiche, dalla campanella */}
          <Stack.Screen name="notifiche" />
          {/* il nuovo post, senza la barra in basso (come nella webapp) */}
          <Stack.Screen name="nuovo" />
          {/* la fotocamera dell'app, a tutto schermo sopra il nuovo post */}
          <Stack.Screen name="fotocamera" options={{ presentation: "fullScreenModal", animation: "fade_from_bottom", contentStyle: { backgroundColor: "#000" }, statusBarStyle: "light" }} />
          {/* la galleria dell'app, sopra il nuovo post (lo sfondo se lo disegna lei) */}
          <Stack.Screen name="galleria" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
          {/* dall'ingranaggio del profilo le impostazioni (elenco e sottopagine); Modifica profilo dal riquadro */}
          <Stack.Screen name="modifica" />
          <Stack.Screen name="impostazioni/index" />
          <Stack.Screen name="impostazioni/[sezione]" />
          <Stack.Screen name="impostazioni/email" />
          <Stack.Screen name="impostazioni/password" />
          <Stack.Screen name="username" />
          <Stack.Screen name="elimina-account" />
          <Stack.Screen name="bloccati" />
          <Stack.Screen name="archiviati" />
          <Stack.Screen name="admin" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        {/* il link d'invito e i link sbagliati: con o senza accesso (dalla 0.32.0) */}
        <Stack.Screen name="i/[code]" />
        <Stack.Screen name="+not-found" />
      </Stack>
      {/* gli avvisi in basso (showToast), sopra tutte le schermate */}
      <ToastHost />
      {signedIn ? <TutorialHost /> : null}
      {/* le notifiche push native (dalla 0.22.0) */}
      {signedIn ? <PushHost userId={user?.id ?? ""} /> : null}
    </ThemeProvider>
    </View>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RootStack />
      </AuthProvider>
    </QueryClientProvider>
  );
}
