import { useEffect } from "react";
import { Link, isRouteErrorResponse, useRouteError } from "react-router";
import { reportClientError } from "../../common/client-errors";
import { EmptyState, buttonClass } from "../components/ui";

export function ErrorPage({ notFound: forceNotFound }: { notFound?: boolean }) {
  const error = useRouteError();
  const notFound = forceNotFound || (isRouteErrorResponse(error) && error.status === 404);
  // Dalla 2.36.0 l'errore arriva anche al team.
  useEffect(() => {
    if (notFound) return;
    console.error(error);
    reportClientError(error);
  }, [error, notFound]);
  return (
    <main className="pt-safe mx-auto w-full max-w-2xl px-4 pt-16">
      <EmptyState emoji={notFound ? "🤷" : "💀"} title={notFound ? "Pagina non trovata" : "Qualcosa è andato storto"}>
        <p>{notFound ? "Questa pagina non esiste o è stata spostata." : "Ricarica la pagina e riprova."}</p>
        {notFound ? null : (
          <button type="button" onClick={() => window.location.reload()} className={`${buttonClass("primary", "sm")} mt-5 mr-2`}>
            Ricarica
          </button>
        )}
        <Link to="/" className={`${buttonClass(notFound ? "primary" : "secondary", "sm")} mt-5`}>
          Torna alla Home
        </Link>
      </EmptyState>
    </main>
  );
}
