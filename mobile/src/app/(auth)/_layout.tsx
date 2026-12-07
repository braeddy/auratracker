import { Stack } from "expo-router";

/** Landing, accesso e registrazione senza barra in alto, come nella webapp; il modulo scorre sopra la landing. */
export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" } }} />;
}
