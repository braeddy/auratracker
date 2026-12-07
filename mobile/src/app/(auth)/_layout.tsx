import { Stack } from "expo-router";

/** Accesso e registrazione senza barra in alto, come nella webapp. */
export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" }, animation: "fade" }} />;
}
