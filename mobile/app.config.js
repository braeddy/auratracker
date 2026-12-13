// Aggiunge ad app.json solo ciò che dipende dall'ambiente (dalla 0.21.0).
// NSAllowsLocalNetworking permette all'app di parlare in http con un server della rete di casa (il worker
// o Metro sul Mac, per esempio http://192.168.1.20:5173). Serve solo in sviluppo: nella build per lo store
// resta spento, così Apple vede solo connessioni https. Si accende con un EXPO_PUBLIC_API_URL in http
// oppure con AURA_LOCAL_NETWORK=1 (telefono vero con Metro sul Mac); poi `npx expo prebuild --platform ios`.
module.exports = ({ config }) => {
  const localNetwork =
    process.env.AURA_LOCAL_NETWORK === "1" || /^http:\/\//.test(process.env.EXPO_PUBLIC_API_URL ?? "");
  return {
    ...config,
    ios: {
      ...config.ios,
      infoPlist: {
        ...config.ios?.infoPlist,
        NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: localNetwork },
      },
    },
  };
};
