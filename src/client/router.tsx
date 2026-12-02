import { Navigate, createBrowserRouter } from "react-router";
import { AppShell, GuestOnly, RequireAuth } from "./components/Layout";
import { ChooseGroupPage } from "./pages/ChooseGroupPage";
import { LoginPage, RegisterPage } from "./pages/AuthPages";
import { ErrorPage } from "./pages/ErrorPage";
import { FeedPage } from "./pages/FeedPage";
import { CreateGroupPage, InvitePage, JoinWithCodePage } from "./pages/GroupFormPages";
import { GroupLayout } from "./pages/GroupLayout";
import { GroupSettingsPage } from "./pages/GroupSettingsPage";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { MemberProfilePage } from "./pages/MemberProfilePage";
import { NewPostPage } from "./pages/NewPostPage";
import { PostPage } from "./pages/PostPage";
import { HomePage } from "./pages/HomePage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { FriendsPage } from "./pages/FriendsPage";
import { ProfilePage } from "./pages/ProfilePage";
import { SettingsPage } from "./pages/SettingsPage";

export const router = createBrowserRouter([
  {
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
          { path: "notifiche", element: <NotificationsPage /> },
          { path: "amici", element: <FriendsPage /> },
          { path: "profilo", element: <ProfilePage /> },
          { path: "impostazioni", element: <SettingsPage /> },
          { path: "nuovo", element: <ChooseGroupPage /> },
          { path: "gruppi/nuovo", element: <CreateGroupPage /> },
          { path: "unisciti", element: <JoinWithCodePage /> },
          { path: "join/:code", element: <InvitePage /> },
          {
            path: "g/:groupId",
            element: <GroupLayout />,
            children: [
              { index: true, element: <FeedPage /> },
              { path: "membri", element: <GroupSettingsPage /> },
              // vecchio indirizzo delle impostazioni del gruppo
              { path: "impostazioni", element: <Navigate to="../membri" replace /> },
              { path: "nuovo", element: <NewPostPage /> },
              { path: "p/:postId", element: <PostPage /> },
              { path: "classifica", element: <LeaderboardPage /> },
              { path: "m/:userId", element: <MemberProfilePage /> },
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
