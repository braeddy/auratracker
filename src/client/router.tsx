import { Navigate, Outlet, ScrollRestoration, createBrowserRouter, useParams } from "react-router";
import { AppShell, GuestOnly, RequireAuth } from "./components/Layout";
import { LoginPage, RegisterPage } from "./pages/AuthPages";
import { ErrorPage } from "./pages/ErrorPage";
import { FriendsPage } from "./pages/FriendsPage";
import { CreateGroupPage, InvitePage, JoinWithCodePage } from "./pages/GroupFormPages";
import { GroupLayout } from "./pages/GroupLayout";
import { GroupSettingsPage } from "./pages/GroupSettingsPage";
import { GroupsPage } from "./pages/GroupsPage";
import { HomePage } from "./pages/HomePage";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { NewPostPage } from "./pages/NewPostPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { PostPage } from "./pages/PostPage";
import { ProfileSettingsPage } from "./pages/ProfilePage";
import { SettingsPage } from "./pages/SettingsPage";
import { MyProfilePage, UserProfilePage } from "./pages/UserProfilePage";

/** Vecchi indirizzi dei gruppi (link nelle notifiche push già ricevute, segnalibri): portano alle pagine nuove. */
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
              { path: "profilo", element: <MyProfilePage /> },
              { path: "profilo/modifica", element: <ProfileSettingsPage /> },
              { path: "impostazioni", element: <SettingsPage /> },
              { path: "gruppi", element: <GroupsPage /> },
              { path: "gruppi/nuovo", element: <CreateGroupPage /> },
              { path: "unisciti", element: <JoinWithCodePage /> },
              { path: "join/:code", element: <InvitePage /> },
              { path: "g/:groupId/p/:postId", element: <OldPostLink /> },
              { path: "g/:groupId/m/:userId", element: <OldMemberLink /> },
              { path: "g/:groupId/nuovo", element: <Navigate to="/nuovo" replace /> },
              {
                path: "g/:groupId",
                element: <GroupLayout />,
                children: [
                  { index: true, element: <LeaderboardPage /> },
                  { path: "membri", element: <GroupSettingsPage /> },
                  // vecchi indirizzi delle sezioni del gruppo
                  { path: "classifica", element: <Navigate to=".." replace /> },
                  { path: "impostazioni", element: <Navigate to="../membri" replace /> },
                ],
              },
            ],
          },
        ],
      },
      { path: "*", element: <ErrorPage notFound /> },
    ],
  },
]);
