import { Pressable, View } from "react-native";
import { useOpenProfile } from "@/lib/profile-link";
import { useCommentLikes } from "@common/social";
import { useColors } from "@/theme/colors";
import { Sheet } from "./admin-ui";
import { UserName } from "./badges";
import { Avatar, ErrorBox, Spinner, Txt } from "./ui";

/** Chi ha messo «mi piace» a un commento (dalla 0.26.0, come la webapp 2.30.0): si apre tenendo premuto il cuore. */
export function CommentLikesSheet({ commentId, onClose }: { commentId: string | null; onClose: () => void }) {
  const c = useColors();
  const likes = useCommentLikes(commentId);
  const openProfile = useOpenProfile();
  return (
    <Sheet visible={commentId !== null} title="❤️ Piace a" onClose={onClose}>
      {likes.isPending ? <Spinner /> : null}
      {likes.isError ? <ErrorBox message={likes.error.message} onRetry={() => void likes.refetch()} /> : null}
      {likes.data?.length === 0 ? <Txt style={{ color: c.muted }}>Ancora a nessuno.</Txt> : null}
      {likes.data && likes.data.length > 0 ? (
        <View style={{ borderRadius: 16, backgroundColor: c.card, overflow: "hidden" }}>
          {likes.data.map((u, i) => (
            <Pressable
              key={u.id}
              onPress={() => {
                onClose();
                openProfile(u.id);
              }}
              accessibilityRole="link"
              accessibilityLabel={`${u.displayName}, @${u.username}`}
              style={({ pressed }) => ({
                minHeight: 56,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderTopWidth: i > 0 ? 1 : 0,
                borderTopColor: c.line,
                backgroundColor: pressed ? c.fill : "transparent",
              })}
            >
              <Avatar user={u} size={40} />
              <Txt numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
                <Txt style={{ fontWeight: "600" }}>
                  <UserName user={u} />
                </Txt>
                <Txt style={{ color: c.muted }}> @{u.username}</Txt>
              </Txt>
            </Pressable>
          ))}
        </View>
      ) : null}
    </Sheet>
  );
}
