import { Stack } from "expo-router";

/**
 * Landing, accesso e registrazione senza barra in alto, come nella webapp.
 * Accesso e registrazione arrivano in dissolvenza (dalla 0.16.0): il movimento lo fa la loro scheda, che sale dal basso.
 */
export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" } }}>
      <Stack.Screen name="accedi" options={{ animation: "fade" }} />
      <Stack.Screen name="password-dimenticata" options={{ animation: "fade" }} />
      <Stack.Screen name="register" options={{ animation: "fade" }} />
    </Stack>
  );
}
