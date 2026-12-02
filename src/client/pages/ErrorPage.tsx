import { Link, isRouteErrorResponse, useRouteError } from "react-router";
import { EmptyState, buttonClass } from "../components/ui";

export function ErrorPage({ notFound: forceNotFound }: { notFound?: boolean }) {
  const error = useRouteError();
  const notFound = forceNotFound || (isRouteErrorResponse(error) && error.status === 404);
  if (!notFound) console.error(error);
  return (
    <main className="pt-safe mx-auto w-full max-w-2xl px-4 pt-16">
      <EmptyState emoji={notFound ? "🤷" : "💀"} title={notFound ? "Pagina non trovata" : "Qualcosa è andato storto"}>
        <p>{notFound ? "Questa pagina non esiste o è stata spostata." : "Ricarica la pagina e riprova."}</p>
        <Link to="/" className={`${buttonClass("primary", "sm")} mt-5`}>
          Torna alla Home
        </Link>
      </EmptyState>
    </main>
  );
}
