import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FriendRow, RowList } from "@/components/friend-row";
import { showToast } from "@/components/toast";
import { Button, EmptyState, ErrorBox, Spinner, TOP_BAR_HEIGHT, TopBar, Txt } from "@/components/ui";
import { useBlock, useBlockedUsers } from "@common/reports";
import { usePullRefresh } from "@/lib/use-pull-refresh";
import { useColors, useWall } from "@/theme/colors";

/**
 * Persone bloccate (dalla 0.11.0), come /profilo/bloccati della webapp: da «Modifica profilo» → Account.
 * Ognuna con «Sblocca». Lo sai solo tu: chi è bloccato non riceve avvisi.
 */
export default function BlockedScreen() {
  const c = useColors();
  const wall = useWall();
  const insets = useSafeAreaInsets();
  const blocked = useBlockedUsers();
  const block = useBlock();
  const [scrolled, setScrolled] = useState(false);
  const top = insets.top + TOP_BAR_HEIGHT;
  const { refreshControl, scrollProps } = usePullRefresh(() => blocked.refetch(), top);

  return (
    <View style={[{ flex: 1 }, wall]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
        scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT }}
        refreshControl={refreshControl}
        {...scrollProps((e) => setScrolled(e.nativeEvent.contentOffset.y > 2))}
        scrollEventThrottle={32}
      >
        <Txt style={{ color: c.muted, lineHeight: 22, marginBottom: 16 }}>
          Chi blocchi non vede i tuoi post e il tuo profilo, non può commentare né chiederti l'amicizia, e tu non vedi i suoi. Non riceve nessun avviso, né
          quando lo blocchi né quando lo sblocchi.
        </Txt>
        {blocked.isPending ? <Spinner /> : null}
        {blocked.isError ? <ErrorBox message={blocked.error.message} onRetry={() => void blocked.refetch()} /> : null}
        {blocked.data?.length === 0 ? (
          <EmptyState emoji="🕊️" title="Nessuna persona bloccata">
            Per bloccare qualcuno apri il suo profilo e tocca «Blocca».
          </EmptyState>
        ) : null}
        {blocked.data && blocked.data.length > 0 ? (
          <RowList>
            {blocked.data.map((u) => (
              <FriendRow
                key={u.id}
                user={u}
                action={
                  <Button
                    title="Sblocca"
                    variant="secondary"
                    disabled={block.isPending}
                    style={{ minHeight: 40, paddingHorizontal: 16 }}
                    onPress={() =>
                      block.mutate(
                        { userId: u.id, block: false },
                        { onSuccess: () => showToast({ message: `Hai sbloccato ${u.displayName}.` }), onError: (e) => showToast({ message: e.message }) },
                      )
                    }
                  />
                }
              />
            ))}
          </RowList>
        ) : null}
      </ScrollView>
      <TopBar title="Persone bloccate" back bell={false} smallTitle scrolled={scrolled} />
    </View>
  );
}
