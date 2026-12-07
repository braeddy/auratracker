import { Tabs } from "expo-router/js-tabs";
import { TabBar } from "@/components/tab-bar";

/**
 * Barra in basso disegnata come quella della webapp (capsula di vetro più il cerchio «+»),
 * non quella del sistema: l'app deve essere uguale alla webapp.
 */
export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: "transparent" }, animation: "none" }}
    >
      <Tabs.Screen name="(home)" />
      <Tabs.Screen name="amici" />
      <Tabs.Screen name="classifica" />
      <Tabs.Screen name="profilo" />
      <Tabs.Screen name="nuovo" />
    </Tabs>
  );
}
