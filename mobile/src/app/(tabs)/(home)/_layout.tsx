import { Stack } from "expo-router";

/** La Home ha la sua barra in alto (TopBar), come nella webapp: niente intestazione del sistema. */
export default function HomeLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" } }} />;
}
