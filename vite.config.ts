import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { readFileSync } from "node:fs";
import { VitePWA } from "vite-plugin-pwa";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

export default defineConfig({
  build: { chunkSizeWarningLimit: 700 },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Su Cloudflare Workers Builds è disponibile il commit della build.
    __APP_COMMIT__: JSON.stringify((process.env.WORKERS_CI_COMMIT_SHA ?? "").slice(0, 7) || "locale"),
    // Stesso valore per app e Worker (la configurazione viene letta una volta per ambiente): è l'«impronta» della build.
    __BUILD_TIME__: JSON.stringify((process.env.AURA_BUILD_TIME ??= new Date().toISOString())),
  },
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false, // registrazione manuale in src/client/pwa.ts
      includeManifestIcons: false, // già incluse da globPatterns
      manifest: {
        name: "AuraTracker",
        short_name: "AuraTracker",
        description: "Il gioco dell'aura tra amici: proponi, vota, scala la classifica.",
        lang: "it",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#ebecf0",
        background_color: "#ebecf0",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Shell dell'app in cache; navigazioni → index.html (SPA), tranne le API.
        // dei caratteri basta il latino (gli altri alfabeti si scaricano solo se servono)
        globPatterns: ["**/*.{js,css,html,svg,png,ico}", "**/*-latin-wght-normal-*.woff2"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        // Notifiche push: gestori "push" e "notificationclick".
        importScripts: ["/push-sw.js"],
        // La versione nuova si attiva subito, senza aspettare che tutte le schede dell'app vengano chiuse.
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            // Le API passano SEMPRE dalla rete: nessun dato vecchio o di un altro utente dalla cache.
            urlPattern: ({ url }) => url.pathname.startsWith("/api/"),
            handler: "NetworkOnly",
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
});
