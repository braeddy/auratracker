import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EmptyState, TOP_BAR_HEIGHT, TopBar, useTabBarSpace } from "./ui";

/**
 * Schermate che arrivano con le prossime fasi: la barra in alto come nella webapp (Amici e Classifica hanno
 * il titolo grande nella barra) e uno stato vuoto che rimanda ad auratracker.it.
 */
export function ComingSoon({ title, emoji }: { title: string; emoji: string }) {
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const [scrolled, setScrolled] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR_HEIGHT + 8, paddingHorizontal: 16, paddingBottom: tabBarSpace }}
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 2)}
        scrollEventThrottle={32}
      >
        <EmptyState emoji={emoji} title={`${title} arriva presto`}>
          Nell'app arriva con la prossima versione. Intanto la trovi su auratracker.it.
        </EmptyState>
      </ScrollView>
      <TopBar title={title} titleInBar scrolled={scrolled} />
    </View>
  );
}
