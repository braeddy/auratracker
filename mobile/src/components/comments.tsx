import { LIMITS } from "@shared/schemas";
import type { Post } from "@shared/types";
import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useCurrentUser } from "@/lib/auth";
import { useOpenProfile } from "@/lib/profile-link";
import { useAddComment, useComments, useDeleteComment } from "@/lib/social";
import { timeAgo } from "@/lib/time";
import { font, useColors } from "@/theme/colors";
import { ArrowUpIcon, FlagIcon, TrashIcon } from "./icons";
import { ReportSheet } from "./report-sheet";
import { Avatar, ErrorBox, glassTint, Section, Spinner, Txt } from "./ui";

/** Per quanto si può annullare l'eliminazione di un commento (il toast della webapp). */
const UNDO_MS = 4000;

/**
 * Commenti del post (Comments della webapp): elenco, campo per scriverne uno e cestino sui tuoi
 * (chi ha scritto il post può togliere anche quelli degli altri, `canModerate`). Niente conferma:
 * il commento lascia il posto a «Commento eliminato · Annulla» e sparisce davvero dopo 4 secondi.
 */
export function Comments({ post, canModerate, onInputFocus, onInputBlur }: { post: Post; canModerate: boolean; onInputFocus?: () => void; onInputBlur?: () => void }) {
  const c = useColors();
  const me = useCurrentUser();
  const openProfile = useOpenProfile();
  const comments = useComments(post.id);
  const add = useAddComment(post.id);
  const remove = useDeleteComment(post.id);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<Set<string>>(new Set());
  // commento da segnalare (dalla 0.11.0)
  const [reporting, setReporting] = useState<{ kind: "comment"; id: string; name: string } | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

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
    add.mutate(body, { onSuccess: () => setText("") });
  }

  const list = comments.data;
  const visible = list?.filter((x) => !pending.has(x.id)).length ?? 0;
  const canSend = !!text.trim() && !add.isPending;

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
                        {x.author.displayName}
                      </Txt>
                      <Txt style={{ fontSize: 14, color: c.muted }}> · {timeAgo(x.createdAt)}</Txt>
                    </Txt>
                    <Txt selectable style={{ lineHeight: 21 }}>
                      {x.body}
                    </Txt>
                  </View>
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

        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            onFocus={onInputFocus}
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
        {add.error ? (
          <View style={{ marginTop: 12 }}>
            <ErrorBox message={add.error.message} />
          </View>
        ) : null}
      </View>
      <ReportSheet target={reporting} onClose={() => setReporting(null)} />
    </Section>
  );
}
