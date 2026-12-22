// Aggiunge ad app.json solo ciò che dipende dall'ambiente (dalla 0.21.0).
// NSAllowsLocalNetworking permette all'app di parlare in http con un server della rete di casa (il worker
// o Metro sul Mac, per esempio http://192.168.1.20:5173). Serve solo in sviluppo: nella build per lo store
// resta spento, così Apple vede solo connessioni https. Si accende con un EXPO_PUBLIC_API_URL in http
// oppure con AURA_LOCAL_NETWORK=1 (telefono vero con Metro sul Mac); poi `npx expo prebuild --platform ios`.
//
// Notifiche push (dalla 0.22.0): il plugin di expo-notifications aggiunge la capacità Push a iOS, che la firma
// gratuita (team personale, certificato di 7 giorni) non permette. Per questo entra solo con AURA_PUSH_ENV:
// «development» (simulatore, o telefono con l'account Apple Developer) o «production» (TestFlight/App Store).
// Senza, l'app si firma come prima e in Impostazioni → Notifiche dice che sul telefono non ci sono. Su Android serve google-services.json (dal progetto Firebase) in questa cartella: è fuori
// da git e, se manca, l'app si costruisce lo stesso ma senza push.
const fs = require("fs");
const path = require("path");

module.exports = ({ config }) => {
  const googleServices = path.join(__dirname, "google-services.json");
  const push = ["development", "production"].includes(process.env.AURA_PUSH_ENV ?? "") ? process.env.AURA_PUSH_ENV : "off";
  const localNetwork =
    process.env.AURA_LOCAL_NETWORK === "1" || /^http:\/\//.test(process.env.EXPO_PUBLIC_API_URL ?? "");
  return {
    ...config,
    ios: {
      ...config.ios,
      // Link di auratracker.it che aprono l'app (dalla 0.32.0): come la Push, la firma gratuita non li permette.
      ...(push === "off" ? {} : { associatedDomains: ["applinks:auratracker.it"] }),
      infoPlist: {
        ...config.ios?.infoPlist,
        NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: localNetwork },
      },
    },
    android: {
      ...config.android,
      ...(fs.existsSync(googleServices) ? { googleServicesFile: "./google-services.json" } : {}),
    },
    extra: { ...config.extra, push },
    // Il plugin va sempre elencato: Expo lo applicherebbe comunque da solo (con la Push accesa) solo perché il
    // pacchetto è installato. Da spento gli diciamo di non aggiungere aps-environment (corretto nella 0.22.0).
    plugins: [
      ...(config.plugins ?? []),
      ["expo-notifications", push === "off" ? { enableRemoteNotifications: false } : { mode: push, color: "#6b4fd8" }],
    ],
  };
};
