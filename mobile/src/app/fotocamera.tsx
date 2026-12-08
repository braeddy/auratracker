import { CameraView, useCameraPermissions, useMicrophonePermissions, type CameraType } from "expo-camera";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, StatusBar, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CloseIcon, FlashIcon, FlashOffIcon, SwitchCameraIcon } from "@/components/icons";
import { glassTint, Spinner, Txt } from "@/components/ui";
import { deliverCapture, type PickedMedia } from "@/lib/capture";

/** Video al massimo di 3 minuti (con 50 MB di limite sul server). */
const MAX_SECONDS = 180;

type Mode = "picture" | "video";

/** Pulsante tondo di vetro scuro sopra il mirino. */
function DarkButton({ label, onPress, children, size = 48 }: { label: string; onPress: () => void; children: React.ReactNode; size?: number }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255, 255, 255, 0.16)",
        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.25)",
        transform: [{ scale: pressed ? 0.9 : 1 }],
      })}
    >
      {children}
    </Pressable>
  );
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * La fotocamera dell'app (non quella di sistema): mirino a tutto schermo, «Foto» o «Video», scatto, flash e cambio
 * fotocamera; poi l'anteprima con «Riprova» e «Usa». Quello che scegli torna al nuovo post (`deliverCapture`).
 */
export default function CameraScreen() {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const [camPerm, requestCam] = useCameraPermissions();
  const [micPerm, requestMic] = useMicrophonePermissions();
  // `?solo=foto`: la foto profilo (niente video, si parte dalla fotocamera davanti)
  const onlyPhotos = useLocalSearchParams<{ solo?: string }>().solo === "foto";
  const [facing, setFacing] = useState<CameraType>(onlyPhotos ? "front" : "back");
  const [flash, setFlash] = useState(false);
  const [mode, setMode] = useState<Mode>("picture");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [shot, setShot] = useState<PickedMedia | null>(null);

  // chiede il permesso della fotocamera appena si apre
  useEffect(() => {
    if (camPerm && !camPerm.granted && camPerm.canAskAgain) void requestCam();
  }, [camPerm, requestCam]);

  // il contatore durante la registrazione
  useEffect(() => {
    if (!recording) return;
    setSeconds(0);
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  async function takePicture() {
    if (!camera.current || busy) return;
    setBusy(true);
    try {
      const p = await camera.current.takePictureAsync({ quality: 0.9, exif: false });
      setShot({ uri: p.uri, type: "image", width: p.width, height: p.height });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleRecording() {
    if (!camera.current) return;
    if (recording) {
      camera.current.stopRecording();
      return;
    }
    if (!micPerm?.granted) {
      const p = await requestMic();
      if (!p.granted) {
        setError("Per registrare un video con l'audio serve il microfono: permettilo nelle Impostazioni.");
        return;
      }
    }
    setRecording(true);
    try {
      // H.264 (avc1): la webapp lo mostra su tutti i browser
      const v = await camera.current.recordAsync({ maxDuration: MAX_SECONDS, codec: "avc1" });
      if (v?.uri) setShot({ uri: v.uri, type: "video", width: 0, height: 0, mimeType: /\.mp4$/i.test(v.uri) ? "video/mp4" : "video/quicktime" });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRecording(false);
    }
  }

  function use() {
    if (!shot) return;
    deliverCapture(shot);
    router.back();
  }

  const close = () => (recording ? camera.current?.stopRecording() : router.back());

  // permesso negato
  if (camPerm && !camPerm.granted && !camPerm.canAskAgain) {
    return (
      <View style={{ flex: 1, backgroundColor: "#000", padding: 24, paddingTop: insets.top + 12 }}>
        <StatusBar barStyle="light-content" />
        <DarkButton label="Chiudi" onPress={() => router.back()}>
          <CloseIcon size={22} color="#fff" />
        </DarkButton>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16 }}>
          <Txt style={{ color: "#fff", fontSize: 20, fontWeight: "700", textAlign: "center" }}>La fotocamera non è permessa</Txt>
          <Txt style={{ color: "rgba(255,255,255,0.7)", textAlign: "center" }}>Per scattare una foto o registrare un video, permetti l'accesso alla fotocamera nelle Impostazioni.</Txt>
          <Pressable onPress={() => void Linking.openSettings()} style={[{ height: 48, paddingHorizontal: 24, borderRadius: 24, justifyContent: "center" }, glassTint]}>
            <Txt style={{ color: "#fff", fontWeight: "600" }}>Apri Impostazioni</Txt>
          </Pressable>
        </View>
      </View>
    );
  }

  if (shot) return <Review shot={shot} onRetake={() => setShot(null)} onUse={use} />;

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <StatusBar barStyle="light-content" />
      {/* il mirino, con gli angoli arrotondati come lo schermo, tra la barra in alto e i comandi */}
      <View style={{ position: "absolute", top: insets.top + 64, left: 0, right: 0, bottom: insets.bottom + 150, borderRadius: 28, overflow: "hidden", backgroundColor: "#111" }}>
        {camPerm?.granted ? (
          <CameraView
            ref={camera}
            style={{ flex: 1 }}
            facing={facing}
            mode={mode}
            flash={flash ? "on" : "off"}
            enableTorch={mode === "video" && flash}
            mirror={facing === "front"}
            onCameraReady={() => {
              setReady(true);
              setError(null);
            }}
            onMountError={(e) => setError(e.message || "La fotocamera non è disponibile su questo dispositivo.")}
          />
        ) : null}
        {!ready || error ? (
          <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", padding: 32 }}>
            {error ? <Txt style={{ color: "rgba(255,255,255,0.75)", textAlign: "center" }}>{error}</Txt> : <Spinner color="#fff" />}
          </View>
        ) : null}
      </View>

      {/* in alto: chiudi, durata della registrazione, flash */}
      <View style={{ position: "absolute", top: insets.top + 8, left: 16, right: 16, height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <DarkButton label="Chiudi" onPress={close}>
          <CloseIcon size={22} color="#fff" />
        </DarkButton>
        {recording ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 16, backgroundColor: "#dc2626", paddingHorizontal: 12, paddingVertical: 4 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#fff" }} />
            <Txt style={{ color: "#fff", fontWeight: "700", fontVariant: ["tabular-nums"] }}>{fmt(seconds)}</Txt>
          </View>
        ) : null}
        <DarkButton label={flash ? "Spegni il flash" : "Accendi il flash"} onPress={() => setFlash((f) => !f)}>
          {flash ? <FlashIcon size={22} color="#facc15" /> : <FlashOffIcon size={22} color="#fff" />}
        </DarkButton>
      </View>

      {/* in basso: Foto / Video, scatto, cambio fotocamera */}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 8, alignItems: "center", gap: 14 }}>
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: 4, borderRadius: 18, backgroundColor: "rgba(255, 255, 255, 0.12)", padding: 3, opacity: recording || onlyPhotos ? 0 : 1 }} pointerEvents={onlyPhotos ? "none" : "auto"}>
          {(["picture", "video"] as const).map((m) => {
            const on = mode === m;
            return (
              <Pressable
                key={m}
                disabled={recording}
                onPress={() => setMode(m)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={{ height: 30, paddingHorizontal: 16, borderRadius: 15, justifyContent: "center", backgroundColor: on ? "rgba(255, 255, 255, 0.9)" : "transparent" }}
              >
                <Txt style={{ fontSize: 14, fontWeight: "700", color: on ? "#1d182d" : "#fff" }}>{m === "picture" ? "Foto" : "Video"}</Txt>
              </Pressable>
            );
          })}
        </View>
        <View style={{ width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 32 }}>
          <View style={{ width: 52 }} />
          <Pressable
            onPress={() => void (mode === "picture" ? takePicture() : toggleRecording())}
            disabled={!ready || busy}
            accessibilityRole="button"
            accessibilityLabel={mode === "picture" ? "Scatta" : recording ? "Ferma la registrazione" : "Registra"}
            style={({ pressed }) => ({
              width: 80,
              height: 80,
              borderRadius: 40,
              borderWidth: 4,
              borderColor: "#fff",
              alignItems: "center",
              justifyContent: "center",
              opacity: ready ? 1 : 0.4,
              transform: [{ scale: pressed ? 0.92 : 1 }],
            })}
          >
            <View
              style={{
                width: recording ? 30 : 64,
                height: recording ? 30 : 64,
                borderRadius: recording ? 8 : 32,
                backgroundColor: mode === "video" ? "#ef4444" : "#fff",
              }}
            />
          </Pressable>
          <View style={{ width: 52, opacity: recording ? 0 : 1 }}>
            <DarkButton label="Cambia fotocamera" size={52} onPress={() => !recording && setFacing((f) => (f === "back" ? "front" : "back"))}>
              <SwitchCameraIcon size={24} color="#fff" />
            </DarkButton>
          </View>
        </View>
      </View>
    </View>
  );
}

/** Dopo lo scatto: la foto o il video a tutto schermo, «Riprova» o «Usa». */
function Review({ shot, onRetake, onUse }: { shot: PickedMedia; onRetake: () => void; onUse: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <StatusBar barStyle="light-content" />
      <View style={{ position: "absolute", top: insets.top + 64, left: 0, right: 0, bottom: insets.bottom + 150, borderRadius: 28, overflow: "hidden" }}>
        {shot.type === "video" ? <ReviewVideo uri={shot.uri} /> : <Image source={{ uri: shot.uri }} style={{ flex: 1 }} contentFit="contain" accessibilityLabel="La foto scattata" />}
      </View>
      <View style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 40, flexDirection: "row", gap: 12 }}>
        <Pressable
          onPress={onRetake}
          accessibilityRole="button"
          style={({ pressed }) => ({ flex: 1, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255, 255, 255, 0.16)", transform: [{ scale: pressed ? 0.97 : 1 }] })}
        >
          <Txt style={{ color: "#fff", fontSize: 17, fontWeight: "600" }}>Riprova</Txt>
        </Pressable>
        <Pressable
          onPress={onUse}
          accessibilityRole="button"
          style={({ pressed }) => [{ flex: 1, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.97 : 1 }] }, glassTint]}
        >
          <Txt style={{ color: "#fff", fontSize: 17, fontWeight: "600" }}>{shot.type === "video" ? "Usa il video" : "Usa la foto"}</Txt>
        </Pressable>
      </View>
    </View>
  );
}

function ReviewVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.loop = true;
    p.play();
  });
  return <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} accessibilityLabel="Il video registrato" />;
}
