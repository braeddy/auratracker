import { Link, isRouteErrorResponse, useRouteError } from "react-router";
import { EmptyState } from "../components/ui";

export function ErrorPage({ notFound: forceNotFound }: { notFound?: boolean }) {
  const error = useRouteError();
  const notFound = forceNotFound || (isRouteErrorResponse(error) && error.status === 404);
  if (!notFound) console.error(error);
  return (
    <main className="pt-safe px-safe mx-auto max-w-lg">
      <EmptyState emoji={notFound ? "🤷" : "💀"} title={notFound ? "Pagina non trovata" : "Qualcosa è andato storto"}>
        <p>{notFound ? "Questa pagina non esiste." : "Si è verificato un errore imprevisto. Ricarica la pagina e riprova."}</p>
        <Link to="/" className="mt-4 inline-block font-bold text-aura-400">
          Torna alla Home
        </Link>
      </EmptyState>
    </main>
  );
}
