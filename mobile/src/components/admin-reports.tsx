import type { AdminReport } from "@shared/types";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { useAdminReports, useResolveReport } from "@common/reports";
import { timeAgo } from "@/lib/time";
import { useColors } from "@/theme/colors";
import { Loading, formatDateTime } from "./admin-ui";
import { Segmented } from "./settings-ui";
import { showToast } from "./toast";
import { Avatar, Button, EmptyState, ErrorBox, Txt, authSource } from "./ui";

const KIND_LABEL: Record<AdminReport["kind"], string> = { post: "Post", comment: "Commento", user: "Persona", vote: "Aura data" };
// cosa toglie «Togli» (per l'aura data, dalla 0.14.0, solo quell'aura: chi l'ha data resta)
const REMOVE_WHAT: Record<Exclude<AdminReport["kind"], "user">, { label: string; done: string }> = {
  post: { label: "il post", done: "Post tolto." },
  comment: { label: "il commento", done: "Commento tolto." },
  vote: { label: "l'aura", done: "Aura tolta: la persona del post torna com'era." },
};

// foto profilo segnalata dal controllo automatico (dalla 0.32.0)
const REMOVE_AVATAR = { label: "la foto profilo", done: "Foto profilo tolta." };

/**
 * «Segnalazioni» della dashboard admin (dalla 0.11.0, come la scheda 🚩 della webapp 2.16.0): da controllare entro
 * 24 ore, lo promettono i Termini d'uso. Togli il contenuto, elimina l'account o lascia com'è.
 */
export function ReportsTab() {
  const [open, setOpen] = useState(true);
  const q = useAdminReports(open);
  return (
    <>
      <Segmented
        label="Quali segnalazioni"
        value={open ? "aperte" : "chiuse"}
        onChange={(v) => setOpen(v === "aperte")}
        options={[
          { value: "aperte", label: "Da controllare" },
          { value: "chiuse", label: "Chiuse" },
        ]}
        style={{ marginBottom: 16 }}
      />
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} /> : null}
      {!q.isError && q.data?.length === 0 ? (
        <EmptyState emoji={open ? "🕊️" : "🗂️"} title={open ? "Nessuna segnalazione da controllare" : "Nessuna segnalazione chiusa"}>
          {open ? "Quando qualcuno segnala un post, un commento o una persona, o il controllo automatico ha un dubbio su una foto, arriva qui e su Telegram." : undefined}
        </EmptyState>
      ) : null}
      <View style={{ gap: 12 }}>
        {q.data?.map((r) => (
          <ReportCard key={r.id} r={r} />
        ))}
      </View>
    </>
  );
}

/** Le foto del post segnalato (dalla 0.32.0), coperte finché non le si vuole vedere: possono essere brutte. */
function ReportMedia({ r }: { r: AdminReport }) {
  const c = useColors();
  const [shown, setShown] = useState(false);
  const photos = r.media.filter((m) => m.type === "image");
  const videos = r.media.length - photos.length;
  return (
    <>
      {photos.length > 0 ? (
        <Button
          title={shown ? "Nascondi" : photos.length > 1 ? `👁️ Mostra le foto (${photos.length})` : "👁️ Mostra la foto"}
          variant="secondary"
          style={{ minHeight: 44, paddingHorizontal: 16, alignSelf: "flex-start" }}
          onPress={() => setShown(!shown)}
        />
      ) : null}
      {shown
        ? photos.map((m, i) => (
            <Image
              key={m.url}
              source={authSource(m.url)}
              accessibilityLabel={`Foto segnalata ${i + 1}`}
              contentFit="contain"
              style={{ width: "100%", height: 320, borderRadius: 12, backgroundColor: c.fill }}
            />
          ))
        : null}
      {videos > 0 ? <Txt style={{ fontSize: 14, color: c.muted }}>{videos === 1 ? "C'è un video: si guarda" : `Ci sono ${videos} video: si guardano`} dalla dashboard sul sito.</Txt> : null}
    </>
  );
}

function ReportCard({ r }: { r: AdminReport }) {
  const c = useColors();
  const resolve = useResolveReport();
  const who = r.targetUser?.displayName ?? "account eliminato";
  const late = r.status === "open" && Date.now() - r.createdAt > 24 * 60 * 60_000;
  const removeWhat = r.kind !== "user" ? REMOVE_WHAT[r.kind] : r.auto ? REMOVE_AVATAR : null;

  function act(action: "remove" | "delete_account" | "dismiss", done: string) {
    resolve.mutate({ id: r.id, action }, { onSuccess: () => showToast({ message: done }), onError: (e) => showToast({ message: e.message }) });
  }
  function ask(title: string, text: string, label: string, action: "remove" | "delete_account", done: string) {
    Alert.alert(title, text, [
      { text: "Annulla", style: "cancel" },
      { text: label, style: "destructive", onPress: () => act(action, done) },
    ]);
  }
  const open = () => {
    if (r.kind === "user" && r.targetUser) router.push(`/u/${r.targetUser.id}`);
    else if (r.postId) router.push(`/p/${r.postId}`);
  };
  // l'aura data si apre sul post anche se quell'aura non c'è più
  const canOpen = r.kind === "user" ? !!r.targetUser : !!r.postId && (r.exists || r.kind === "vote");

  return (
    <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <View style={{ borderRadius: 999, backgroundColor: c.badSoft, paddingHorizontal: 10, paddingVertical: 2 }}>
          <Txt style={{ fontSize: 14, fontWeight: "700", color: c.badInk }}>{r.kind === "user" && r.auto ? "Foto profilo" : KIND_LABEL[r.kind]}</Txt>
        </View>
        <Txt style={{ flex: 1, fontSize: 14, fontWeight: "600" }}>{r.reasonLabel}</Txt>
        <Txt style={{ fontSize: 14, fontWeight: late ? "700" : "400", color: late ? c.badInk : c.muted }}>
          {late ? "⏰ " : ""}
          {timeAgo(r.createdAt)}
        </Txt>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {r.targetUser ? <Avatar user={r.targetUser} size={40} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt style={{ fontWeight: "600" }}>{who}</Txt>
          {r.targetUser ? <Txt style={{ fontSize: 14, color: c.muted }}>@{r.targetUser.username}</Txt> : null}
        </View>
        {canOpen ? (
          <Txt onPress={open} accessibilityRole="link" style={{ fontWeight: "600", color: c.brandInk, padding: 8 }}>
            Apri
          </Txt>
        ) : null}
      </View>

      {r.snapshot ? (
        <View style={{ borderRadius: 12, backgroundColor: c.fill, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Txt selectable>{r.snapshot}</Txt>
        </View>
      ) : null}
      <ReportMedia r={r} />
      {!r.exists && (r.kind !== "user" || r.auto) ? (
        <Txt style={{ fontSize: 14, color: c.muted }}>{r.kind === "vote" ? "Quest'aura non c'è più: è stata tolta o cambiata." : "Il contenuto non c'è più."}</Txt>
      ) : null}
      {r.note ? (
        <Txt>
          <Txt style={{ color: c.muted }}>Nota: </Txt>
          {r.note}
        </Txt>
      ) : null}
      <Txt style={{ fontSize: 14, color: c.muted }}>
        {r.auto ? "🤖 Controllo automatico delle foto" : `Segnalato da ${r.reporter ? `@${r.reporter.username}` : "un account eliminato"}`}
        {r.sameTarget > 1 ? ` · ${r.sameTarget} segnalazioni aperte su questo contenuto` : ""}
      </Txt>

      {r.status === "open" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {removeWhat && r.exists ? (
            <Button
              title={`Togli ${removeWhat.label}`}
              variant="danger"
              disabled={resolve.isPending}
              loading={resolve.isPending && resolve.variables?.action === "remove"}
              style={{ minHeight: 44, paddingHorizontal: 16 }}
              onPress={() => ask(`Togliere ${removeWhat.label} di ${who}?`, "Non si può annullare.", "Togli", "remove", removeWhat.done)}
            />
          ) : null}
          {r.targetUser ? (
            <Button
              title="Elimina l'account"
              variant="danger"
              disabled={resolve.isPending}
              loading={resolve.isPending && resolve.variables?.action === "delete_account"}
              style={{ minHeight: 44, paddingHorizontal: 16 }}
              onPress={() =>
                ask(
                  `Eliminare l'account di ${who}?`,
                  `@${r.targetUser!.username}: spariscono per sempre profilo, post, commenti e amicizie. Non si può annullare.`,
                  "Elimina",
                  "delete_account",
                  "Account eliminato.",
                )
              }
            />
          ) : null}
          <Button
            title="Va bene così"
            variant="secondary"
            disabled={resolve.isPending}
            style={{ minHeight: 44, paddingHorizontal: 16 }}
            onPress={() => act("dismiss", "Segnalazione chiusa: lasciato tutto com'è.")}
          />
        </View>
      ) : (
        <Txt style={{ fontSize: 14, fontWeight: "600" }}>
          {r.status === "removed" ? "🗑️ Tolto" : "👌 Lasciato com'è"}
          {r.resolvedBy ? ` da ${r.resolvedBy}` : ""}
          {r.resolvedAt ? ` · ${formatDateTime(r.resolvedAt)}` : ""}
        </Txt>
      )}
    </View>
  );
}
