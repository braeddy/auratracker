import type { AppUpdateInfo } from "@shared/types";
import { isOlderVersion } from "@shared/version";
import { useQuery } from "@tanstack/react-query";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, type ReactNode } from "react";
import { Linking, Platform, View } from "react-native";
import { reportClientError } from "@common/client-errors";
import { get } from "@/lib/api";
import { APP_VERSION } from "@/lib/changelog";
import { useWall } from "@/theme/colors";
import { Button, EmptyState, Txt, Wordmark } from "./ui";

/** Le schermate che prendono il posto dell'app intera (dalla 0.32.0): errore imprevisto e versione troppo vecchia. */
function FullScreen({ emoji, title, text, children }: { emoji: string; title: string; text: string; children: ReactNode }) {
  const wall = useWall();
  return (
    <View style={[{ flex: 1, justifyContent: "center", paddingHorizontal: 24, paddingVertical: 60 }, wall]}>
      <View style={{ alignItems: "center" }}>
        <Wordmark />
      </View>
      <EmptyState emoji={emoji} title={title}>
        {text}
      </EmptyState>
      <View style={{ width: "100%", maxWidth: 384, alignSelf: "center", gap: 12 }}>{children}</View>
    </View>
  );
}

/** Errore durante il disegno di una schermata: invece di chiudersi, l'app lo dice e riparte da capo con «Riprova». */
export function CrashScreen({ error, retry }: { error: Error; retry: () => void }) {
  useEffect(() => {
    reportClientError(error);
    // se succede all'avvio, la schermata iniziale coprirebbe questa
    void SplashScreen.hideAsync();
  }, [error]);
  return (
    <FullScreen emoji="💀" title="Qualcosa è andato storto" text="L'app ha avuto un errore. Riprova: se succede ancora, chiudila e riaprila.">
      <Button title="Riprova" onPress={retry} />
    </FullScreen>
  );
}

/**
 * La versione minima la decide il server (APP_MIN_VERSION in wrangler.jsonc). Si controlla all'avvio e quando l'app
 * torna in primo piano, al massimo una volta all'ora; se il controllo non riesce si entra lo stesso.
 */
export function useRequiredUpdate(): AppUpdateInfo | null {
  const { data } = useQuery({
    queryKey: ["versione-minima"],
    queryFn: ({ signal }) => get<{ app?: AppUpdateInfo }>("/version", signal),
    staleTime: 60 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
  return data?.app && isOlderVersion(APP_VERSION, data.app.min) ? data.app : null;
}

export function UpdateScreen({ info }: { info: AppUpdateInfo }) {
  const url = Platform.OS === "ios" ? info.ios : info.android;
  return (
    <FullScreen emoji="🚀" title="Aggiorna l'app" text="Questa versione è troppo vecchia per continuare. Il tuo account e la tua aura restano dove sono.">
      <Button title="Aggiorna" onPress={() => void Linking.openURL(url)} />
      <Txt style={{ textAlign: "center", fontSize: 13, opacity: 0.6 }}>
        Hai la {APP_VERSION}, serve almeno la {info.min}
      </Txt>
    </FullScreen>
  );
}
