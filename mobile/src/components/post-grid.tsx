import { formatFull } from "@shared/aura";
import { joinNames } from "@shared/people";
import type { Post } from "@shared/types";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { formatCompact } from "@/lib/format";
import { useVideoThumb } from "@/lib/video-thumbs";
import { font, useColors } from "@/theme/colors";
import { GalleryIcon, VideoIcon } from "./icons";
import { authSource, Txt } from "./ui";

/**
 * Griglia dei post del profilo (PostGrid della webapp): tre riquadri quadrati per riga, separati da 6px,
 * angoli e bordo propri. Foto riempiono il riquadro, i post senza foto mostrano l'inizio del testo;
 * in basso la pastiglia verde o rossa con l'aura del post.
 */
export function PostGrid({ posts, by }: { posts: Post[]; by: "about" | "author" }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {posts.map((post) => (
        // un tocco apre il post (/p/:id), come il Link della webapp
        <Pressable
          key={post.id}
          onPress={() => router.push(`/p/${post.id}`)}
          style={({ pressed }) => ({ width: "32.2%", aspectRatio: 1, opacity: pressed ? 0.85 : 1 })}
        >
          <PostTile post={post} by={by} />
        </Pressable>
      ))}
    </View>
  );
}

function PostTile({ post, by }: { post: Post; by: "about" | "author" }) {
  const c = useColors();
  const first = (name: string) => name.split(" ")[0]!;
  const authorIn = post.people.some((u) => u.id === post.author.id);
  const otherLabel =
    by === "author" ? `su ${joinNames(post.people.map((u) => first(u.displayName)))}` : authorIn && post.people.length === 1 ? "da sé" : `da ${first(post.author.displayName)}`;
  const total = BigInt(post.auraTotal);
  const count = post.media?.length ?? 0;
  const kind = count > 1 ? `${count} foto e video` : post.mediaType === "video" ? "Video" : post.imageUrl ? "Foto" : "Post";
  const pill = total > 0n ? { bg: c.upSoft, fg: c.upInk } : total < 0n ? { bg: c.downSoft, fg: c.downInk } : { bg: c.fillStrong, fg: c.muted };
  return (
    <View accessible accessibilityRole="link" accessibilityLabel={`${kind} ${otherLabel}. ${formatFull(total, true)} aura`} style={{ flex: 1, borderRadius: 16, overflow: "hidden", backgroundColor: c.fill }}>
      {post.imageUrl && post.mediaType !== "video" ? (
        <Image source={authSource(post.imageUrl)} style={{ flex: 1 }} contentFit="cover" transition={150} />
      ) : post.imageUrl ? (
        <VideoTile url={post.imageUrl} />
      ) : (
        <View style={{ flex: 1, backgroundColor: c.card, padding: 10, paddingBottom: 36 }}>
          <Txt numberOfLines={1} style={{ fontSize: 12, fontWeight: "600", color: c.muted }}>
            {otherLabel}
          </Txt>
          <Txt numberOfLines={3} style={{ marginTop: 4, fontSize: 13, lineHeight: 17, fontWeight: "500" }}>
            {post.body}
          </Txt>
        </View>
      )}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: 16, borderWidth: 1, borderColor: c.line }} />
      {count > 1 ? (
        // più foto o video (dalla 0.13.0, come la webapp 2.18.0)
        <View style={{ position: "absolute", top: 6, right: 6, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(0, 0, 0, 0.45)", alignItems: "center", justifyContent: "center" }}>
          <GalleryIcon size={16} color="#fff" />
        </View>
      ) : post.mediaType === "video" && post.imageUrl ? (
        <View style={{ position: "absolute", top: 6, right: 6, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(0, 0, 0, 0.45)", alignItems: "center", justifyContent: "center" }}>
          <VideoIcon size={16} color="#fff" />
        </View>
      ) : null}
      <View style={{ position: "absolute", bottom: 6, left: 6, maxWidth: "90%", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: pill.bg }}>
        <Text numberOfLines={1} style={[font, { fontSize: 12, fontWeight: "800", color: pill.fg, fontVariant: ["tabular-nums"] }]}>
          {formatCompact(total, true)}
        </Text>
      </View>
    </View>
  );
}

/** Riquadro di un video (dalla 0.13.4): un fotogramma del video, prima era nero. */
function VideoTile({ url }: { url: string }) {
  const thumb = useVideoThumb(url);
  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      {thumb ? <Image source={thumb} style={{ flex: 1 }} contentFit="cover" transition={150} /> : null}
    </View>
  );
}
