import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router";
import { ApiError, onUnauthorized } from "../common/http";
import { configureStorage } from "../common/storage";
import { meKey } from "./api/auth";
import { watchErrors } from "./lib/errors";
import { startViewportFix } from "./lib/viewport";
import { registerServiceWorker } from "./pwa";
import { router } from "./router";
import "./styles/index.css";
// tema, vetro e grandezza del testo: applicati prima del primo disegno
import "./lib/prefs";

// bozze, tutorial, suggerimenti nascosti e annuncio (src/common/storage.ts) stanno nel localStorage del browser
try {
  configureStorage(window.localStorage);
} catch {
  // localStorage vietato (alcune navigazioni private): restano in memoria finché la pagina è aperta
}

watchErrors();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
      refetchOnWindowFocus: true,
    },
  },
});

// Sessione scaduta: azzera l'utente, RequireAuth rimanda al login.
onUnauthorized(() => queryClient.setQueryData(meKey, null));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

startViewportFix();
registerServiceWorker();
