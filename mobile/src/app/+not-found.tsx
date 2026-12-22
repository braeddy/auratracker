import { router } from "expo-router";
import { View } from "react-native";
import { Button, EmptyState } from "@/components/ui";

/** Un link che l'app non conosce (dalla 0.32.0): senza questa expo-router mostra la sua pagina in inglese. */
export default function NotFoundScreen() {
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 16 }}>
      <EmptyState emoji="🫥" title="Pagina non trovata">
        Il link che hai aperto non porta da nessuna parte.
      </EmptyState>
      <Button title="Torna alla Home" onPress={() => router.replace("/")} />
    </View>
  );
}
