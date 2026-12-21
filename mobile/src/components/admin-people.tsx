import type { AdminUserFilter, AdminUserInfo, AdminUserRow, AdminUserSort } from "@shared/types";
import { useState, type ReactNode } from "react";
import { Alert, Pressable, TextInput, View } from "react-native";
import { useAdminCommunity, useAdminUser, useAdminUserList, useAdminUserSearch, useAdminUsers, useSetUserFlag } from "@common/admin";
import { useCurrentUser } from "@/lib/auth";
import { useOpenProfile } from "@/lib/profile-link";
import { timeAgo } from "@/lib/time";
import { font, useColors } from "@/theme/colors";
import { UserModeration } from "./admin-moderation";
import { Chip, ChipRow, Fact, Loading, Note, Sheet, formatDateTime } from "./admin-ui";
import { RowList } from "./friend-row";
import { SearchIcon } from "./icons";
import { UserName } from "./badges";
import { AuraNumber } from "./post-card";
import { Segmented, Toggle } from "./settings-ui";
import { showToast } from "./toast";
import { Button, EmptyState, ErrorBox, Section, Txt } from "./ui";

/**
 * «Utenti» e «Post» della dashboard admin. Nella webapp tre elenchi di persone (e classifica più post) stanno uno
 * sotto l'altro, con la scheda della persona che si apre dentro l'elenco; qui un elenco alla volta e la scheda in un
 * foglio, con «Apri profilo».
 */

type UsersView = "tutti" | "nuovi" | "attivi" | "soli";

export function UsersTab() {
  const c = useColors();
  const q = useAdminUsers();
  const [search, setSearch] = useState("");
  const [view, setView] = useState<UsersView>("tutti");
  const [picked, setPicked] = useState<string | null>(null);
  const results = useAdminUserSearch(search);
  const searching = search.trim().replace(/^@/, "").length >= 2;

  return (
    <>
      <View style={{ marginBottom: 16, height: 48, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.field, paddingHorizontal: 14 }}>
        <SearchIcon size={20} color={c.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Cerca per nome o @username"
          placeholderTextColor={c.muted}
          selectionColor={c.brand}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          textContentType="none"
          clearButtonMode="while-editing"
          returnKeyType="search"
          accessibilityLabel="Cerca utenti"
          style={[font, { flex: 1, height: "100%", fontSize: 16, color: c.ink }]}
        />
      </View>

      {searching ? (
        <Section title="Risultati">
          {results.isPending ? <Loading /> : null}
          {results.isError ? <ErrorBox message={results.error.message} /> : null}
          {results.data?.length === 0 ? <Txt style={{ paddingHorizontal: 4, color: c.muted }}>Nessun utente trovato.</Txt> : null}
          {results.data?.length ? <UserList users={results.data} onPick={setPicked} right={(u) => <AuraNumber value={(u as AdminUserRow & { aura: string }).aura} style={{ fontSize: 15 }} />} /> : null}
        </Section>
      ) : (
        <>
          <Segmented<UsersView>
            label="Quali utenti mostrare"
            value={view}
            onChange={setView}
            options={[
              { value: "tutti", label: "Tutti" },
              { value: "nuovi", label: "Nuovi" },
              { value: "attivi", label: "Attivi", a11y: "Più attivi" },
              { value: "soli", label: "Senza amici" },
            ]}
            style={{ marginBottom: 12 }}
          />
          {view === "tutti" ? <AllUsers onPick={setPicked} /> : null}
          {view !== "tutti" && q.isPending ? <Loading /> : null}
          {view !== "tutti" && q.isError ? <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} /> : null}
          {q.data && view === "nuovi" ? <UserList users={q.data.recent} onPick={setPicked} right={(u) => <Muted>{timeAgo(u.createdAt)}</Muted>} /> : null}
          {q.data && view === "attivi" ? (
            q.data.active.length ? (
              <>
                <UserList
                  users={q.data.active}
                  onPick={setPicked}
                  right={(u) => <Muted>{q.data.active.find((a) => a.id === u.id)!.actions} azioni</Muted>}
                  sub={(u) => {
                    const a = q.data.active.find((x) => x.id === u.id)!;
                    return `${a.posts} post · ${a.votes} aura · ${a.comments} commenti`;
                  }}
                />
                <Note>Negli ultimi 7 giorni.</Note>
              </>
            ) : (
              <Card>Nessuna attività negli ultimi 7 giorni.</Card>
            )
          ) : null}
          {q.data && view === "soli" ? (
            q.data.lonely.total ? (
              <>
                <UserList users={q.data.lonely.users} onPick={setPicked} right={(u) => <Muted>{timeAgo(u.createdAt)}</Muted>} />
                <Note>
                  {q.data.lonely.total === 1 ? "1 iscritto" : `${q.data.lonely.total} iscritti`} senza amici, {q.data.lonely.pending} con una richiesta di amicizia in sospeso
                  {q.data.lonely.total > q.data.lonely.users.length ? `; qui i ${q.data.lonely.users.length} più recenti` : ""}.
                </Note>
              </>
            ) : (
              <Card>Tutti gli iscritti hanno almeno un amico.</Card>
            )
          ) : null}
        </>
      )}

      <UserSheet username={picked} onClose={() => setPicked(null)} />
    </>
  );
}

const SORT_OPTIONS: Array<{ value: AdminUserSort; label: string }> = [
  { value: "recenti", label: "Iscrizione" },
  { value: "accesso", label: "Ultimo accesso" },
  { value: "aura", label: "Aura" },
  { value: "amici", label: "Amici" },
];
const FILTER_OPTIONS: Array<{ value: AdminUserFilter; label: string }> = [
  { value: "tutti", label: "Tutti" },
  { value: "verificati", label: "Verificati" },
  { value: "admin", label: "Admin" },
  { value: "sospesi", label: "Sospesi" },
];
const PAGE = 20;

/** Tutti gli utenti con ordinamento e filtri (dalla 0.30.0, come AllUsers della webapp 2.33.0). */
function AllUsers({ onPick }: { onPick: (username: string) => void }) {
  const c = useColors();
  const [sort, setSort] = useState<AdminUserSort>("recenti");
  const [filter, setFilter] = useState<AdminUserFilter>("tutti");
  const [limit, setLimit] = useState(PAGE);
  const q = useAdminUserList(sort, filter);
  const chips = <V extends string>(label: string, options: Array<{ value: V; label: string }>, value: V, set: (v: V) => void) => (
    <View accessibilityLabel={label}>
      <Txt style={{ marginBottom: 6, paddingHorizontal: 4, fontSize: 14, fontWeight: "600", color: c.muted }}>{label}</Txt>
      <ChipRow>
        {options.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            on={value === o.value}
            a11y={`${label}: ${o.label}`}
            onPress={() => {
              set(o.value);
              setLimit(PAGE);
            }}
          />
        ))}
      </ChipRow>
    </View>
  );
  const users = q.data?.users ?? [];
  const byId = new Map(users.map((u) => [u.id, u]));
  return (
    <>
      <View style={{ marginBottom: 12, gap: 10 }}>
        {chips("Ordina per", SORT_OPTIONS, sort, setSort)}
        {chips("Mostra", FILTER_OPTIONS, filter, setFilter)}
      </View>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} /> : null}
      {q.data && !users.length ? <Card>Nessun utente.</Card> : null}
      {users.length ? (
        <>
          <UserList
            users={users.slice(0, limit)}
            onPick={onPick}
            sub={(r) => {
              const u = byId.get(r.id)!;
              return `${u.lastSeenAt ? `visto ${timeAgo(u.lastSeenAt)}` : "mai visto"}${u.admin ? " · 🛡️ admin" : ""}${u.suspended ? " · ⏸️ sospeso" : ""}`;
            }}
            right={(r) => {
              const u = byId.get(r.id)!;
              return sort === "aura" ? (
                <AuraNumber value={u.aura} style={{ fontSize: 15 }} />
              ) : (
                <Muted>{sort === "amici" ? (u.friends === 1 ? "1 amico" : `${u.friends} amici`) : sort === "accesso" ? (u.lastSeenAt ? timeAgo(u.lastSeenAt) : "mai") : timeAgo(u.createdAt)}</Muted>
              );
            }}
          />
          {users.length > limit ? <Button title={`Mostra altri (${users.length - limit})`} variant="secondary" onPress={() => setLimit(limit + PAGE * 2)} style={{ marginTop: 12 }} /> : null}
          <Note>{q.data!.total === 1 ? "1 utente" : `${q.data!.total} utenti`}{q.data!.total > users.length ? `; qui i primi ${users.length}` : ""}.</Note>
        </>
      ) : null}
    </>
  );
}

type CommunityView = "classifica" | "post";

export function CommunityTab() {
  const c = useColors();
  const q = useAdminCommunity();
  const [view, setView] = useState<CommunityView>("classifica");
  const [picked, setPicked] = useState<string | null>(null);
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />;
  const { top, bottom, posts } = q.data;
  if (!top.length) return <EmptyState emoji="🌱" title="Ancora nessun utente" />;

  const row = (u: (typeof top)[number]) => (
    <Pressable
      key={u.id}
      onPress={() => setPicked(u.username)}
      accessibilityRole="button"
      style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? c.fill : undefined })}
    >
      <Txt style={{ width: 28, textAlign: "center", fontWeight: "800", color: c.muted, fontVariant: ["tabular-nums"] }}>{u.rank}</Txt>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt numberOfLines={1} style={{ fontWeight: "600" }}>
          {u.displayName}
        </Txt>
        <Txt numberOfLines={1} style={{ fontSize: 14, color: c.muted }}>
          @{u.username}
        </Txt>
      </View>
      <AuraNumber value={u.aura} style={{ fontSize: 16 }} />
    </Pressable>
  );

  return (
    <>
      <Segmented<CommunityView>
        label="Cosa mostrare"
        value={view}
        onChange={setView}
        options={[
          { value: "classifica", label: "Classifica" },
          { value: "post", label: "Ultimi post" },
        ]}
        style={{ marginBottom: 12 }}
      />
      {view === "classifica" ? (
        <>
          <RowList>
            {top.map(row)}
            {bottom.length ? (
              <Txt key="gap" style={{ paddingVertical: 4, textAlign: "center", color: c.muted }}>
                …
              </Txt>
            ) : null}
            {bottom.map(row)}
          </RowList>
          <Note>Tutti gli iscritti, non solo gli amici: i primi 10{bottom.length ? " e gli ultimi 3" : ""}.</Note>
        </>
      ) : posts.length ? (
        <RowList>
          {posts.map((p) => (
            <View key={p.id} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
              <Txt style={{ fontSize: 14, color: c.muted }}>
                {timeAgo(p.createdAt)} · @{p.author}
                {p.author === p.target && !p.others ? " su di sé" : ` su @${p.target}${p.others ? ` e altri ${p.others}` : ""}`}
                {p.hasMedia ? " · 📷" : ""} · {p.votes} aura
              </Txt>
              {p.body ? (
                <Txt numberOfLines={4} style={{ marginTop: 2 }}>
                  {p.body}
                </Txt>
              ) : null}
            </View>
          ))}
        </RowList>
      ) : (
        <Card>Ancora nessun post in questa stagione.</Card>
      )}
      <UserSheet username={picked} onClose={() => setPicked(null)} />
    </>
  );
}

function Muted({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Txt style={{ fontSize: 14, color: c.muted, fontVariant: ["tabular-nums"] }}>{children}</Txt>;
}

function Card({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 16 }}>
      <Txt style={{ color: c.muted }}>{children}</Txt>
    </View>
  );
}

function UserList({ users, onPick, right, sub }: { users: AdminUserRow[]; onPick: (username: string) => void; right?: (u: AdminUserRow) => ReactNode; sub?: (u: AdminUserRow) => string }) {
  const c = useColors();
  return (
    <RowList>
      {users.map((u) => (
        <Pressable
          key={u.id}
          onPress={() => onPick(u.username)}
          accessibilityRole="button"
          accessibilityLabel={`${u.displayName}, @${u.username}`}
          style={({ pressed }) => ({ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? c.fill : undefined })}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt numberOfLines={1} style={{ fontWeight: "600" }}>
              <UserName user={u} size={14} />
            </Txt>
            <Txt numberOfLines={1} style={{ fontSize: 14, color: c.muted }}>
              @{u.username}
              {sub ? ` · ${sub(u)}` : ""}
            </Txt>
          </View>
          {right?.(u)}
        </Pressable>
      ))}
    </RowList>
  );
}

/** La scheda di una persona in un foglio, con «Apri profilo». */
function UserSheet({ username, onClose }: { username: string | null; onClose: () => void }) {
  const q = useAdminUser(username);
  const openProfile = useOpenProfile();
  const u = q.data;
  return (
    <Sheet visible={username !== null} title={u ? u.displayName : username ? `@${username}` : ""} onClose={onClose}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} /> : null}
      {u ? (
        <>
          <Section>
            <RowList>
              <Fact label="Username">@{u.username}</Fact>
              <Fact label="Aura">
                <AuraNumber value={u.aura} style={{ fontSize: 16 }} />
              </Fact>
              <Fact label="Amici">{u.friends}</Fact>
              <Fact label="Post su questa persona">{u.postsAbout}</Fact>
              <Fact label="Scritti su altri">{u.postsWritten}</Fact>
              <Fact label="Aura data">{`${u.auraGiven} volte`}</Fact>
            </RowList>
          </Section>
          <Section>
            <RowList>
              <Fact label="Iscritto il">{formatDateTime(u.createdAt)}</Fact>
              <Fact label="Ultimo accesso">{u.lastLoginAt ? `${timeAgo(u.lastLoginAt)} · ${formatDateTime(u.lastLoginAt)}` : "mai"}</Fact>
              <Fact label="Ultimo login">{u.lastSignInAt ? formatDateTime(u.lastSignInAt) : "nessuna sessione attiva"}</Fact>
              <Fact label="Notifiche push">{u.pushDevices ? `sì (${u.pushDevices})` : "no"}</Fact>
            </RowList>
          </Section>
          <Section>
            <UserFlags user={u} />
          </Section>
          <Button
            title="Apri profilo"
            variant="secondary"
            onPress={() => {
              onClose();
              // il foglio deve chiudersi prima, altrimenti il profilo si aprirebbe sotto
              setTimeout(() => openProfile(u.id), 350);
            }}
            style={{ marginBottom: 24 }}
          />
          {/* moderazione, sospensione ed eliminazione (dalla 0.30.0) */}
          <UserModeration user={u} onDeleted={onClose} />
        </>
      ) : null}
    </Sheet>
  );
}

/** Badge «verificato» e accesso alla dashboard (dalla 0.25.0): come UserFlags nella webapp (AdminPage). */
function UserFlags({ user }: { user: AdminUserInfo }) {
  const me = useCurrentUser();
  const setFlag = useSetUserFlag();
  const isMe = me.username.toLowerCase() === user.username.toLowerCase();
  const send = (flag: "verified" | "admin", value: boolean) =>
    setFlag.mutate(
      { username: user.username, flag, value },
      {
        onSuccess: () =>
          showToast({
            message:
              flag === "verified"
                ? value
                  ? `${user.displayName} ora è verificato.`
                  : `Badge tolto a ${user.displayName}.`
                : value
                  ? `${user.displayName} ora è admin.`
                  : `${user.displayName} non è più admin.`,
          }),
        onError: (e) => showToast({ message: e.message }),
      },
    );
  const change = (flag: "verified" | "admin", value: boolean) => {
    if (flag !== "admin" || !value) return send(flag, value);
    Alert.alert(
      `Dare a ${user.displayName} l'accesso alla dashboard admin?`,
      "Vedrà statistiche, segnalazioni e bacheca, e potrà aggiungere altri admin.",
      [
        { text: "Annulla", style: "cancel" },
        { text: "Rendi admin", onPress: () => send(flag, value) },
      ],
    );
  };
  const adminHint =
    user.admin === "fixed"
      ? "Admin fisso (ADMIN_USERNAMES): si toglie solo da wrangler.jsonc."
      : isMe
        ? "Non puoi toglierti da solo."
        : "Entra nella dashboard. Nel profilo ha il badge «Team».";
  return (
    <RowList>
      <Toggle
        label="Verificato"
        hint="Spunta viola accanto al nome, ovunque nell'app."
        checked={user.verified}
        disabled={setFlag.isPending}
        onChange={(v) => change("verified", v)}
      />
      <Toggle
        label="Admin"
        hint={adminHint}
        checked={user.admin !== null}
        disabled={setFlag.isPending || user.admin === "fixed" || (isMe && user.admin !== null)}
        onChange={(v) => change("admin", v)}
      />
    </RowList>
  );
}
