import { mentionAtCaret, splitMentions } from "@shared/mentions";
import { offenseError } from "@shared/moderation";
import { LIMITS } from "@shared/schemas";
import type { Comment, Post, UserPublic } from "@shared/types";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, TextInput, View, type ViewInstance } from "react-native";
import { useCurrentUser } from "@/lib/auth";
import { useFriends } from "@common/friends";
import { useOpenProfile } from "@/lib/profile-link";
import { useAddComment, useComments, useDeleteComment, useToggleCommentLike } from "@common/social";
import { timeAgo, useNow } from "@/lib/time";
import { font, useColors } from "@/theme/colors";
import { ArrowUpIcon, FlagIcon, HeartFilledIcon, HeartIcon, TrashIcon } from "./icons";
import { CommentLikesSheet } from "./comment-likes-sheet";
import { ReportSheet } from "./report-sheet";
import { Avatar, ErrorBox, glassTint, Section, Spinner, Txt } from "./ui";
import { UserName } from "./badges";

/** Il testo del commento con le «@username» viola e toccabili, se la persona esiste (come la webapp 2.18.0). */
function CommentBody({ comment, onOpen }: { comment: Comment; onOpen: (id: string) => void }) {
  const c = useColors();
  const byName = new Map((comment.mentions ?? []).map((u) => [u.username.toLowerCase(), u]));
  if (byName.size === 0) return <>{comment.body}</>;
  return (
    <>
      {splitMentions(comment.body).map((part, i) => {
        const user = "mention" in part ? byName.get(part.mention) : undefined;
        return user ? (
          <Txt key={i} onPress={() => onOpen(user.id)} accessibilityRole="link" accessibilityLabel={`${part.text}, ${user.displayName}`} style={{ fontWeight: "600", color: c.brandInk, lineHeight: 21 }}>
            {part.text}
          </Txt>
        ) : (
          part.text
        );
      })}
    </>
  );
}

/** Chi si può citare: le persone del post, l'autore, chi ha commentato e i tuoi amici (tranne te). */
function useMentionCandidates(post: Post, comments: Comment[] | undefined, meId: string): UserPublic[] {
  const friends = useFriends();
  return useMemo(() => {
    const all = new Map<string, UserPublic>();
    const add = (u: UserPublic | null | undefined) => {
      if (u && u.id !== meId && !all.has(u.id)) all.set(u.id, u);
    };
    (post.people ?? [post.target]).forEach(add);
    add(post.author);
    comments?.forEach((x) => add(x.author));
    friends.data?.friends.forEach(add);
    return [...all.values()];
  }, [post, comments, friends.data, meId]);
}

/** Chi corrisponde a quello che si scrive dopo la «@»: username o una parola del nome che inizia così. Al massimo 5. */
function matchCandidates(all: UserPublic[], query: string): UserPublic[] {
  const q = query.toLowerCase();
  const starts = (u: UserPublic) => u.username.toLowerCase().startsWith(q);
  const nameStarts = (u: UserPublic) => u.displayName.toLowerCase().split(/\s+/).some((w) => w.startsWith(q));
  return all.filter((u) => !q || starts(u) || nameStarts(u)).sort((a, b) => Number(starts(b)) - Number(starts(a))).slice(0, 5);
}

/** Per quanto si può annullare l'eliminazione di un commento (il toast della webapp). */
const UNDO_MS = 4000;

/**
 * Commenti del post (Comments della webapp): elenco, campo per scriverne uno e cestino sui tuoi
 * (chi ha scritto il post può togliere anche quelli degli altri, `canModerate`). Niente conferma:
 * il commento lascia il posto a «Commento eliminato · Annulla» e sparisce davvero dopo 4 secondi.
 */
export function Comments({ post, canModerate, onInputFocus, onInputBlur }: { post: Post; canModerate: boolean; onInputFocus?: (row: ViewInstance | null) => void; onInputBlur?: () => void }) {
  const c = useColors();
  const now = useNow();
  const inputRow = useRef<ViewInstance>(null);
  const me = useCurrentUser();
  const openProfile = useOpenProfile();
  const comments = useComments(post.id);
  const add = useAddComment(post.id);
  const remove = useDeleteComment(post.id);
  const like = useToggleCommentLike(post.id);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<Set<string>>(new Set());
  // commento da segnalare (dalla 0.11.0)
  const [reporting, setReporting] = useState<{ kind: "comment"; id: string; name: string } | null>(null);
  const [likesOf, setLikesOf] = useState<string | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  // «@» mentre si scrive: fino a 5 persone sopra il campo (dalla 0.13.0, come la webapp 2.18.0)
  const [caret, setCaret] = useState(0);
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>(undefined);
  const candidates = useMentionCandidates(post, comments.data, me.id);
  const typing = mentionAtCaret(text, caret);
  const suggestions = typing ? matchCandidates(candidates, typing.query) : [];

  function pick(u: UserPublic) {
    if (!typing) return;
    const before = text.slice(0, typing.start);
    const after = text.slice(caret).replace(/^[a-zA-Z0-9_.]*/, "");
    const insert = `@${u.username} `;
    const next = (before + insert + after.replace(/^ /, "")).slice(0, LIMITS.commentMax);
    const pos = Math.min(before.length + insert.length, next.length);
    setText(next);
    setCaret(pos);
    // il cursore va dopo il nome; poi torna libero
    setSelection({ start: pos, end: pos });
    setTimeout(() => setSelection(undefined), 50);
  }

  // uscendo dalla pagina le eliminazioni in attesa partono subito
  useEffect(() => {
    const t = timers.current;
    return () => {
      for (const [id, timer] of t) {
        clearTimeout(timer);
        remove.mutate(id);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unmark = (id: string) =>
    setPending((p) => {
      const n = new Set(p);
      n.delete(id);
      return n;
    });

  function onDelete(id: string) {
    setPending((p) => new Set(p).add(id));
    timers.current.set(
      id,
      setTimeout(() => {
        timers.current.delete(id);
        remove.mutate(id, { onSettled: () => unmark(id) });
      }, UNDO_MS),
    );
  }

  function onUndo(id: string) {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    unmark(id);
  }

  function submit() {
    const body = text.trim();
    if (!body || add.isPending) return;
    add.mutate(body, {
      onSuccess: () => {
        setText("");
        setCaret(0);
      },
    });
  }

  const list = comments.data;
  const visible = list?.filter((x) => !pending.has(x.id)).length ?? 0;
  // Filtro dei testi offensivi (dalla 0.20.0): l'avviso compare mentre si scrive.
  const offense = offenseError(text, "Il commento");
  const canSend = !!text.trim() && !offense && !add.isPending;

  return (
    <Section title={visible > 0 ? `Commenti · ${visible}` : "Commenti"}>
      <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
        {comments.isPending ? <Spinner /> : null}
        {comments.isError ? <ErrorBox message={comments.error.message} onRetry={() => void comments.refetch()} /> : null}
        {list?.length === 0 ? <Txt style={{ paddingBottom: 12, color: c.muted }}>Ancora nessun commento. Scrivi il primo! 🧊</Txt> : null}
        {list && list.length > 0 ? (
          <View style={{ marginBottom: 16, gap: 12 }}>
            {list.map((x) =>
              pending.has(x.id) ? (
                <View key={x.id} style={{ minHeight: 44, borderRadius: 14, backgroundColor: c.fill, paddingLeft: 12, flexDirection: "row", alignItems: "center" }}>
                  <Txt style={{ flex: 1, fontSize: 15, color: c.muted }}>Commento eliminato</Txt>
                  <Pressable onPress={() => onUndo(x.id)} accessibilityRole="button" hitSlop={4} style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: "center" }}>
                    <Txt style={{ fontSize: 15, fontWeight: "700", color: c.brandInk }}>Annulla</Txt>
                  </Pressable>
                </View>
              ) : (
                <View key={x.id} style={{ flexDirection: "row", gap: 12 }}>
                  <Pressable onPress={() => openProfile(x.author.id)} accessibilityRole="link" accessibilityLabel={`Profilo di ${x.author.displayName}`}>
                    <Avatar user={x.author} size={40} />
                  </Pressable>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt style={{ fontSize: 14 }}>
                      <Txt onPress={() => openProfile(x.author.id)} accessibilityRole="link" style={{ fontSize: 14, fontWeight: "600" }}>
                        <UserName user={x.author} size={14} />
                      </Txt>
                      <Txt style={{ fontSize: 14, color: c.muted }}> · {timeAgo(x.createdAt, now)}</Txt>
                    </Txt>
                    <Txt selectable style={{ lineHeight: 21 }}>
                      <CommentBody comment={x} onOpen={openProfile} />
                    </Txt>
                  </View>
                  {/* «mi piace» (dalla 0.17.0): con un worker vecchio i campi mancano e il cuore non c'è */}
                  {x.likes !== undefined ? (
                    <Pressable
                      onPress={() => like.mutate(x)}
                      // pressione lunga: chi ha messo «mi piace» (dalla 0.26.0)
                      onLongPress={() => setLikesOf(x.id)}
                      delayLongPress={400}
                      accessibilityRole="button"
                      accessibilityLabel={`Mi piace${x.likes ? `, ${x.likes}` : ""}`}
                      accessibilityHint="Tieni premuto per vedere a chi piace"
                      accessibilityActions={[{ name: "longpress", label: "A chi piace" }]}
                      onAccessibilityAction={(e) => e.nativeEvent.actionName === "longpress" && setLikesOf(x.id)}
                      accessibilityState={{ selected: !!x.liked }}
                      hitSlop={4}
                      style={({ pressed }) => ({ marginTop: -4, width: 36, minHeight: 44, alignItems: "center", paddingTop: 8, transform: [{ scale: pressed ? 0.9 : 1 }] })}
                    >
                      {x.liked ? <HeartFilledIcon size={18} color={c.brandInk} /> : <HeartIcon size={18} color={c.muted} />}
                      <Txt style={{ height: 16, fontSize: 12, lineHeight: 16, fontWeight: "600", fontVariant: ["tabular-nums"], color: x.liked ? c.brandInk : c.muted }}>{x.likes ? String(x.likes) : ""}</Txt>
                    </Pressable>
                  ) : null}
                  {x.author.id === me.id || canModerate ? (
                    <Pressable
                      onPress={() => onDelete(x.id)}
                      accessibilityRole="button"
                      accessibilityLabel="Elimina commento"
                      style={({ pressed }) => ({ marginTop: -4, marginRight: -8, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.fill : "transparent" })}
                    >
                      <TrashIcon size={20} color={c.muted} />
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() => setReporting({ kind: "comment", id: x.id, name: x.author.displayName })}
                      accessibilityRole="button"
                      accessibilityLabel={`Segnala il commento di ${x.author.displayName}`}
                      style={({ pressed }) => ({ marginTop: -4, marginRight: -8, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.fill : "transparent" })}
                    >
                      <FlagIcon size={18} color={c.muted} />
                    </Pressable>
                  )}
                </View>
              ),
            )}
          </View>
        ) : null}

        {suggestions.length > 0 ? (
          <View accessibilityLabel="Persone da citare" style={{ marginBottom: 8, borderRadius: 16, overflow: "hidden", backgroundColor: c.fill }}>
            {suggestions.map((u) => (
              <Pressable
                key={u.id}
                onPress={() => pick(u)}
                accessibilityRole="button"
                accessibilityLabel={`Cita ${u.displayName}, @${u.username}`}
                style={({ pressed }) => ({ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: pressed ? c.fillStrong : "transparent" })}
              >
                <Avatar user={u} size={32} />
                <Txt numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>
                  <Txt style={{ fontSize: 15, fontWeight: "600" }}>
                    <UserName user={u} size={15} />
                  </Txt>
                  <Txt style={{ fontSize: 15, color: c.muted }}> @{u.username}</Txt>
                </Txt>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* la riga del campo: la pagina la misura per tenerla sopra la tastiera (dalla 0.16.1) */}
        <View ref={inputRow} style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <TextInput
            value={text}
            onChangeText={(t) => {
              setText(t);
              // onSelectionChange arriva dopo: intanto il cursore è in fondo a quello che hai scritto
              setCaret((cur) => (t.length >= text.length ? cur + (t.length - text.length) : Math.min(cur, t.length)));
            }}
            onSelectionChange={(e) => setCaret(e.nativeEvent.selection.end)}
            selection={selection}
            autoCapitalize="sentences"
            onFocus={() => onInputFocus?.(inputRow.current)}
            onBlur={onInputBlur}
            maxLength={LIMITS.commentMax}
            multiline
            placeholder="Scrivi un commento…"
            placeholderTextColor={c.muted}
            selectionColor={c.brand}
            accessibilityLabel="Scrivi un commento"
            autoComplete="off"
            textContentType="none"
            style={[
              font,
              {
                flex: 1,
                minHeight: 48,
                maxHeight: 128,
                borderRadius: 24,
                borderWidth: 1,
                borderColor: c.line,
                backgroundColor: c.field,
                paddingHorizontal: 16,
                paddingTop: 13,
                paddingBottom: 13,
                fontSize: 16,
                color: c.ink,
              },
            ]}
          />
          <Pressable
            onPress={submit}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="Invia commento"
            accessibilityState={{ disabled: !canSend, busy: add.isPending }}
            style={({ pressed }) => [
              { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", opacity: canSend || add.isPending ? 1 : 0.5, transform: [{ scale: pressed ? 0.9 : 1 }] },
              glassTint,
            ]}
          >
            {add.isPending ? <Spinner size={20} color="#fff" /> : <ArrowUpIcon size={20} color="#fff" strokeWidth={2.6} />}
          </Pressable>
        </View>
        {offense ? <Txt style={{ marginTop: 6, paddingHorizontal: 4, fontSize: 14, fontWeight: "600", color: c.badInk }}>{offense}</Txt> : null}
        {add.error ? (
          <View style={{ marginTop: 12 }}>
            <ErrorBox message={add.error.message} />
          </View>
        ) : null}
      </View>
      <CommentLikesSheet commentId={likesOf} onClose={() => setLikesOf(null)} />
      <ReportSheet target={reporting} onClose={() => setReporting(null)} />
    </Section>
  );
}
