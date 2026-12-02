import { createBrowserRouter } from "react-router";
import { AppShell, GuestOnly, RequireAuth } from "./components/Layout";
import { LoginPage, RegisterPage } from "./pages/AuthPages";
import { ErrorPage } from "./pages/ErrorPage";
import { HomePage } from "./pages/HomePage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { ProfilePage } from "./pages/ProfilePage";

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
          { path: "profilo", element: <ProfilePage /> },
        ],
      },
    ],
  },
  { path: "*", element: <ErrorPage notFound /> },
    ],
  },
]);
