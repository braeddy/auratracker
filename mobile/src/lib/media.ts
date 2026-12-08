import type { Post, PostMediaItem } from "@shared/types";

/**
 * Tutte le foto e i video del post, in ordine (come `postMediaList` della webapp 2.18.0). Le risposte vecchie del
 * worker hanno solo imageUrl: allora è un elenco di uno.
 */
export function postMediaList(post: Post): PostMediaItem[] {
  if (post.media && post.media.length > 0) return post.media;
  return post.imageUrl ? [{ url: post.imageUrl, type: post.mediaType ?? "image" }] : [];
}
