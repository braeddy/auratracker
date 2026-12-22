import { Navigate, Outlet, ScrollRestoration, createBrowserRouter, useParams } from "react-router";
import { AppShell, GuestOnly, RequireAuth } from "./components/Layout";
import { AdminPage } from "./pages/AdminPage";
import { LoginPage, RegisterPage } from "./pages/AuthPages";
import { ErrorPage } from "./pages/ErrorPage";
import { InvitePage } from "./pages/InvitePage";
import { ChangeUsernamePage } from "./pages/ChangeUsernamePage";
import { DeleteAccountPage } from "./pages/DeleteAccountPage";
import { AccountEmailPage, ChangePasswordPage, ConfirmEmailPage, ForgotPasswordPage, ResetPasswordPage } from "./pages/PasswordPages";
import { PrivacyPage } from "./pages/PrivacyPage";
import { SupportPage } from "./pages/SupportPage";
import { TermsPage } from "./pages/TermsPage";
import { ArchivedPage } from "./pages/ArchivedPage";
import { BlockedPage } from "./pages/BlockedPage";
import { FriendsPage } from "./pages/FriendsPage";
import { HomePage } from "./pages/HomePage";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { NewPostPage } from "./pages/NewPostPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { PostPage } from "./pages/PostPage";
import { SeasonRecapPage } from "./pages/SeasonRecapPage";
import { ProfileSettingsPage } from "./pages/ProfilePage";
import { AppearanceSettingsPage, InfoSettingsPage, NotificationSettingsPage, SettingsPage } from "./pages/SettingsPage";
import { MyProfilePage, UserProfilePage } from "./pages/UserProfilePage";

/**
 * Vecchi indirizzi dei gruppi (link nelle notifiche push già ricevute, inviti, segnalibri): portano alle pagine nuove.
 * Dalla 2.0.0 i gruppi non ci sono più: tutto quello che era un gruppo porta alla classifica tra amici.
 */
function OldPostLink() {
  const { postId = "" } = useParams();
  return <Navigate to={`/p/${postId}`} replace />;
}
function OldMemberLink() {
  const { userId = "" } = useParams();
  return <Navigate to={`/u/${userId}`} replace />;
}

/**
 * Ogni pagina nuova si apre in cima. Tornando indietro (freccia o gesto) si ritrova invece il punto
 * in cui si era, così nel feed non si perde il segno.
 */
function Root() {
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  );
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <ErrorPage />,
    children: [
      { path: "/login", element: <GuestOnly><LoginPage /></GuestOnly> },
      { path: "/registrati", element: <GuestOnly><RegisterPage /></GuestOnly> },
      // recupero della password e link delle email (dalla 2.35.0): gli ultimi due anche con una sessione aperta
      { path: "/password-dimenticata", element: <GuestOnly><ForgotPasswordPage /></GuestOnly> },
      { path: "/reimposta-password", element: <ResetPasswordPage /> },
      { path: "/conferma-email", element: <ConfirmEmailPage /> },
      // pubblica, con o senza sessione (dalla 2.15.0)
      { path: "/privacy", element: <PrivacyPage /> },
      // pubblici anche i termini d'uso (dalla 2.16.0)
      { path: "/termini", element: <TermsPage /> },
      // il link d'invito (dalla 2.36.0)
      { path: "/i/:code", element: <InvitePage /> },
      // e la pagina di supporto, l'«URL di supporto» dell'App Store (dalla 2.25.0)
      { path: "/supporto", element: <SupportPage /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              { index: true, element: <HomePage /> },
              { path: "nuovo", element: <NewPostPage /> },
              { path: "p/:postId", element: <PostPage /> },
              { path: "u/:userId", element: <UserProfilePage /> },
              { path: "notifiche", element: <NotificationsPage /> },
              { path: "amici", element: <FriendsPage /> },
              // amici stretti tolti nella 2.12.0: il vecchio indirizzo porta ad Amici
              { path: "amici/stretti", element: <Navigate to="/amici" replace /> },
              { path: "profilo", element: <MyProfilePage /> },
              { path: "profilo/modifica", element: <ProfileSettingsPage /> },
              { path: "profilo/username", element: <ChangeUsernamePage /> },
              { path: "profilo/elimina", element: <DeleteAccountPage /> },
              { path: "profilo/bloccati", element: <BlockedPage /> },
              { path: "profilo/archiviati", element: <ArchivedPage /> },
              { path: "impostazioni", element: <SettingsPage /> },
              // le sottopagine delle impostazioni (dalla 2.31.0, prima erano schede ?tab=)
              { path: "impostazioni/aspetto", element: <AppearanceSettingsPage /> },
              { path: "impostazioni/notifiche", element: <NotificationSettingsPage /> },
              { path: "impostazioni/info", element: <InfoSettingsPage /> },
              { path: "impostazioni/password", element: <ChangePasswordPage /> },
              { path: "impostazioni/email", element: <AccountEmailPage /> },
              { path: "classifica", element: <LeaderboardPage /> },
              { path: "stagione/:id", element: <SeasonRecapPage /> },
              // Dashboard admin (dalla 2.8.0): per chi non è admin è «Pagina non trovata».
              { path: "admin", element: <AdminPage /> },
              { path: "g/:groupId/p/:postId", element: <OldPostLink /> },
              { path: "g/:groupId/m/:userId", element: <OldMemberLink /> },
              { path: "g/:groupId/nuovo", element: <Navigate to="/nuovo" replace /> },
              { path: "g/*", element: <Navigate to="/classifica" replace /> },
              { path: "gruppi/*", element: <Navigate to="/classifica" replace /> },
              { path: "unisciti", element: <Navigate to="/classifica" replace /> },
              { path: "join/:code", element: <Navigate to="/classifica" replace /> },
            ],
          },
        ],
      },
      { path: "*", element: <ErrorPage notFound /> },
    ],
  },
]);
