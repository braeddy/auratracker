import { useState } from "react";
import { Link, Navigate, useLocation, useParams, useSearchParams } from "react-router";
import { formatCompact, formatFull } from "../../shared/aura";
import { AURA_PERIODS, auraCharacter, formatDay, historyForPeriod, type AuraPeriod } from "../../shared/auraStats";
import { tierInfo } from "../../shared/seasons";
import type { Trophy, UserProfile } from "../../shared/types";
import { useFriendAction } from "../../common/friends";
import { useBlock } from "../../common/reports";
import { useFeed } from "../../common/posts";
import { useUserProfile } from "../../common/stats";
import { AuraChart } from "../components/AuraChart";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { HeroLabel, heroNumberClass } from "../components/Hero";
import { ArchiveIcon, BlockIcon, ChevronRightIcon, FlagIcon, SettingsIcon, ShieldIcon } from "../components/icons";
import { ReportSheet } from "../components/ReportSheet";
import { useToast } from "../lib/toast";
import { LoadMore } from "../components/InfiniteList";
import { MediaViewer } from "../components/MediaViewer";
import { PostGrid } from "../components/PostGrid";
import { Button, EmptyState, ErrorBox, FullScreenSpinner, Page, Section, Segmented, Spinner, TopBar, buttonClass, cx } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { UserName } from "../components/Badges";

type Tab = "su" | "scritti" | "aura";
const TABS: Tab[] = ["su", "scritti", "aura"];

/** /u/:userId — il profilo di una persona. Il tuo sta su /profilo. */
export function UserProfilePage() {
  const { userId = "" } = useParams();
  const me = useCurrentUser();
  const { search } = useLocation();
  if (userId === me.id) return <Navigate to={`/profilo${search}`} replace />;
  return <ProfileView userId={userId} />;
}

/** /profilo — il tuo profilo; «Modifica profilo» nel riquadro scuro, le impostazioni dietro l'ingranaggio in alto (dalla 2.31.0). */
export function MyProfilePage() {
  const me = useCurrentUser();
  return <ProfileView userId={me.id} />;
}

/**
 * Profilo come in un social: foto, nome, aura e i numeri (post, amici e, solo nel tuo, fatti da te) nel riquadro scuro,
 * poi i post che riguardano la persona, quelli che hai scritto tu (solo nel tuo profilo) e l'andamento dell'aura.
 * Chi non è amico (dalla 2.14.0) vede solo il riquadro scuro e «Profilo privato».
 */
function ProfileView({ userId }: { userId: string }) {
  const profile = useUserProfile(userId);
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.includes(params.get("vista") as Tab) ? (params.get("vista") as Tab) : "su";
  const setTab = (t: Tab) =>
    setParams(
      (p) => {
        if (t === "su") p.delete("vista");
        else p.set("vista", t);
        return p;
      },
      { replace: true, preventScrollReset: true },
    );

  if (profile.isPending) return <FullScreenSpinner />;
  if (profile.isError)
    return (
      <>
        <TopBar title="Profilo" back />
        <Page>
          <ErrorBox error={profile.error} />
        </Page>
      </>
    );

  const p = profile.data;
  const isMe = p.friendship === "self";
  const first = p.user.displayName.split(" ")[0]!;
  // «Fatti da te» (prima «Scritti») c'è solo nel tuo profilo (dalla 2.1.0): i post scritti dagli altri restano loro
  const shown: Tab = !isMe && tab === "scritti" ? "su" : tab;

  return (
    <>
      {isMe ? (
        <TopBar
          large
          title="Profilo"
          bell
          right={
            <Link to="/impostazioni" aria-label="Impostazioni" className="glass grid size-11 place-items-center rounded-full text-ink transition-transform duration-300 ease-spring active:scale-90">
              <SettingsIcon className="size-5" />
            </Link>
          }
        />
      ) : (
        <TopBar title={p.user.displayName} back />
      )}
      <Page>
        <ProfileHero p={p} first={first} onTab={setTab} />
        {!isMe && <SafetyActions p={p} first={first} />}

        {p.isPrivate ? (
          <PrivateNotice p={p} first={first} />
        ) : (
          <>
            <div className="mb-4">
              <Segmented
                label="Cosa vedere"
                value={shown}
                onChange={setTab}
                options={[
                  { value: "su", label: isMe ? "Su di te" : `Su ${first}` },
                  // «Fatti da te» (dalla 2.19.0, prima «Scritti»); ?vista=scritti resta per i link vecchi
                  ...(isMe ? [{ value: "scritti" as const, label: "Fatti da te" }] : []),
                  { value: "aura", label: "Aura" },
                ]}
              />
            </div>

            {shown === "aura" ? (
              <AuraTab p={p} />
            ) : (
              <PostsTab
                userId={p.user.id}
                by={shown === "scritti" ? "author" : "about"}
                empty={
                  shown === "scritti"
                    ? { emoji: "✍️", title: "Non hai ancora fatto post", text: "Tocca + e racconta cosa ha combinato un tuo amico." }
                    : isMe
                      ? { emoji: "🫙", title: "Ancora nessun post su di te", text: "Quando un amico scrive su di te, lo trovi qui." }
                      : {
                          emoji: "🫙",
                          title: `Ancora nessun post su ${first}`,
                          text: p.friendship === "friends" ? `Scrivine uno tu: tocca «Crea un post su ${first}».` : `Vedi i post su ${first} quando siete amici.`,
                        }
                }
              />
            )}
            {shown === "scritti" && (
              <Link to="/profilo/archiviati" className="mt-4 flex min-h-12 items-center gap-3 rounded-2xl bg-card px-4 py-2 font-semibold hover:bg-fill/60 active:bg-fill">
                <ArchiveIcon className="size-5 text-muted" />
                <span className="flex-1">Archiviati</span>
                <ChevronRightIcon className="size-5 text-muted" />
              </Link>
            )}
          </>
        )}
      </Page>
    </>
  );
}

/**
 * Profilo privato (dalla 2.14.0): chi non è amico vede solo il riquadro scuro, senza post, grafico e record.
 * Il pulsante per l'amicizia sta già nel riquadro.
 */
function PrivateNotice({ p, first }: { p: UserProfile; first: string }) {
  if (p.blockedByMe)
    return (
      <EmptyState emoji="🚫" title={`Hai bloccato ${first}`}>
        {`${first} non vede i tuoi post e il tuo profilo, non può commentare né chiederti l'amicizia. Non riceve nessun avviso.`}
      </EmptyState>
    );
  const why =
    p.friendship === "outgoing"
      ? `Hai chiesto l'amicizia a ${first}: quando accetta vedi i post su ${first} e l'andamento della sua aura.`
      : p.friendship === "incoming"
        ? `Accetta la richiesta di ${first} per vedere i post su ${first} e l'andamento della sua aura.`
        : `Diventa amico di ${first} per vedere i post su ${first} e l'andamento della sua aura.`;
  return (
    <EmptyState emoji="🔒" title="Profilo privato">
      {why}
    </EmptyState>
  );
}

/**
 * Trofei delle stagioni finite (dalla 2.27.0): una medaglia per ogni stagione chiusa in una fascia, la più recente
 * per prima. Sono pubblici come l'aura: si vedono anche nei profili privati.
 */
function Trophies({ trophies }: { trophies: Trophy[] }) {
  if (trophies.length === 0) return null;
  return (
    <ul className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="Trofei delle stagioni">
      {trophies.map((t) => {
        const info = tierInfo(t.tier);
        return (
          <li
            key={t.season.id}
            className="flex shrink-0 items-center gap-2 rounded-2xl bg-white/10 py-1.5 pr-3 pl-2"
            title={`${info.label} · ${formatFull(t.aura, true)}`}
          >
            <span className="text-[1.375rem] leading-none" aria-hidden>
              {info.emoji}
            </span>
            <span className="text-sm leading-tight">
              <span className="block font-bold" style={{ color: info.color === "#a1a1aa" ? "#d4d4d8" : undefined }}>
                {info.label}
              </span>
              <span className="block text-white/75">
                {t.season.emoji} {t.season.name}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Il riquadro scuro: chi è, l'aura, i numeri e l'azione principale. */
function ProfileHero({ p, first, onTab }: { p: UserProfile; first: string; onTab: (t: Tab) => void }) {
  const friend = useFriendAction();
  const isMe = p.friendship === "self";
  // toccando la foto profilo si apre grande, come le foto dei post (dalla 2.4.0)
  const [photoOpen, setPhotoOpen] = useState(false);
  const stat = (n: number, label: string) => (
    <>
      <span className="text-[1.375rem] leading-none font-extrabold tabular-nums">{n.toLocaleString("it-IT")}</span>
      <span className="text-sm text-white/75">{label}</span>
    </>
  );
  const tile =
    "flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/10 px-2 py-2 text-center transition-[transform,background-color] duration-300 ease-spring hover:bg-white/15 active:scale-[.97]";

  return (
    <section className="hero-surface mb-4 rounded-3xl p-5 pt-6">
      <div className="flex items-center gap-4">
        {p.user.avatarUrl ? (
          <button
            type="button"
            onClick={() => setPhotoOpen(true)}
            aria-label={`Ingrandisci la foto di ${p.user.displayName}`}
            className="shrink-0 rounded-full transition-transform duration-300 ease-spring active:scale-95"
          >
            <Avatar user={p.user} size={84} frame={p.frame} className="ring-4 ring-white/15" />
          </button>
        ) : (
          <Avatar user={p.user} size={84} frame={p.frame} className="ring-4 ring-white/15" />
        )}
        {photoOpen && p.user.avatarUrl && <MediaViewer items={[{ src: p.user.avatarUrl, alt: `Foto di ${p.user.displayName}` }]} onClose={() => setPhotoOpen(false)} />}
        <div className="min-w-0">
          <h2 className="text-[1.5rem] leading-tight font-extrabold tracking-[-0.02em] break-words">
            <UserName user={p.user} onDark />
          </h2>
          <p className="text-base text-white/75">
            @{p.user.username}
            {p.friendship === "friends" && " · amici"}
          </p>
          {/* badge «Team» solo qui nel profilo (dalla 2.29.0): chi gestisce AuraTracker */}
          {p.admin && (
            <span className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-full bg-white/15 px-3 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur-sm">
              <ShieldIcon className="size-4" />
              Team AuraTracker
            </span>
          )}
        </div>
      </div>

      {/* la descrizione scritta dall'utente (dalla 2.31.0) al posto delle frasi automatiche sull'aura */}
      {p.bio ? (
        <p className="mt-4 text-base leading-snug break-words whitespace-pre-line text-white/90">{p.bio}</p>
      ) : (
        isMe && (
          <Link to="/profilo/modifica" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-white/80 hover:text-white">
            <span aria-hidden>＋</span> Aggiungi una descrizione
          </Link>
        )
      )}

      <div className="mt-5">
        <HeroLabel>{isMe ? "La tua aura" : `Aura di ${first}`}</HeroLabel>
        {/* verde o rosso come ovunque: dentro hero-surface i due colori diventano più chiari (index.css) */}
        <AuraNumber value={p.aura} signed colored className={cx(heroNumberClass, "mt-1")} />
      </div>

      <Trophies trophies={p.trophies ?? []} />

      <div className={cx("mt-5 grid gap-2", isMe ? "grid-cols-3" : "grid-cols-2")}>
        {p.isPrivate ? (
          <div className={cx(tile, "hover:bg-white/10 active:scale-100")}>{stat(p.postsAboutCount, "post")}</div>
        ) : (
          <button type="button" className={tile} onClick={() => onTab("su")} aria-label={`${p.postsAboutCount} post su ${isMe ? "di te" : first}`}>
            {stat(p.postsAboutCount, "post")}
          </button>
        )}
        {isMe ? (
          <Link to="/amici" className={tile} aria-label={`${p.friendsCount} amici`}>
            {stat(p.friendsCount, p.friendsCount === 1 ? "amico" : "amici")}
          </Link>
        ) : (
          <div className={cx(tile, "hover:bg-white/10 active:scale-100")}>{stat(p.friendsCount, p.friendsCount === 1 ? "amico" : "amici")}</div>
        )}
        {isMe && (
          <button type="button" className={tile} onClick={() => onTab("scritti")} aria-label={`${p.postsWrittenCount} post fatti da te`}>
            {stat(p.postsWrittenCount, "fatti da te")}
          </button>
        )}
      </div>

      {/* «Modifica profilo» di nuovo qui (dalla 2.31.0): l'ingranaggio in alto apre le Impostazioni */}
      {isMe && (
        <Link
          to="/profilo/modifica"
          className="mt-4 flex min-h-11 w-full items-center justify-center rounded-full bg-white/15 px-4 text-[0.9375rem] font-semibold text-white ring-1 ring-white/20 transition-[transform,background-color] duration-300 ease-spring hover:bg-white/20 active:scale-[.98]"
        >
          Modifica profilo
        </Link>
      )}
      {!isMe && !p.blockedByMe && (
        <div className="mt-4">
          {p.friendship === "friends" && (
            <Link to={`/nuovo?persona=${p.user.id}`} className={cx(buttonClass("primary", "sm"), "w-full")}>
              Crea un post su {first}
            </Link>
          )}
          {(p.friendship === "none" || p.friendship === "incoming") && (
            <Button size="sm" className="w-full" loading={friend.isPending} onClick={() => friend.mutate({ userId: p.user.id, action: "add" })}>
              {p.friendship === "incoming" ? `Accetta la richiesta di ${first}` : "Aggiungi agli amici"}
            </Button>
          )}
          {p.friendship === "outgoing" && <p className="text-center text-sm text-white/75">Richiesta di amicizia inviata</p>}
        </div>
      )}
      {friend.error && (
        <div className="mt-3">
          <ErrorBox error={friend.error} />
        </div>
      )}
    </section>
  );
}

/**
 * Segnala e blocca (dalla 2.16.0), sotto il riquadro scuro nel profilo degli altri: le chiedono gli store
 * per le app con contenuti degli utenti. Bloccare toglie l'amicizia; chi è bloccato non riceve avvisi.
 */
function SafetyActions({ p, first }: { p: UserProfile; first: string }) {
  const [reporting, setReporting] = useState(false);
  const block = useBlock();
  const toast = useToast();
  const btn = "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-semibold text-muted hover:bg-fill disabled:opacity-50";
  return (
    <div className="-mt-1 mb-3 flex flex-wrap justify-center gap-1">
      <button type="button" className={btn} onClick={() => setReporting(true)}>
        <FlagIcon className="size-5" />
        Segnala
      </button>
      {p.blockedByMe ? (
        <button
          type="button"
          className={btn}
          disabled={block.isPending}
          onClick={() => block.mutate({ userId: p.user.id, block: false }, { onSuccess: () => toast({ message: `Hai sbloccato ${first}.` }) })}
        >
          <BlockIcon className="size-5" />
          Sblocca
        </button>
      ) : (
        <button
          type="button"
          className={btn}
          disabled={block.isPending}
          onClick={() => {
            const msg = `Bloccare ${p.user.displayName}? ${p.friendship === "friends" ? "Non sarete più amici. " : ""}${first} non vedrà i tuoi post e il tuo profilo, non potrà commentare né chiederti l'amicizia, e tu non vedrai i suoi. Non riceve nessun avviso.`;
            if (confirm(msg)) block.mutate({ userId: p.user.id, block: true }, { onSuccess: () => toast({ message: `Hai bloccato ${first}.` }) });
          }}
        >
          <BlockIcon className="size-5" />
          Blocca
        </button>
      )}
      {block.error && (
        <div className="w-full">
          <ErrorBox error={block.error} />
        </div>
      )}
      {reporting && <ReportSheet kind="user" targetId={p.user.id} name={p.user.displayName} onClose={() => setReporting(false)} />}
    </div>
  );
}

/** I post su di lui o scritti da lui, tra quelli che puoi vedere. */
function PostsTab({ userId, by, empty }: { userId: string; by: "about" | "author"; empty: { emoji: string; title: string; text?: string } }) {
  const posts = useFeed(by === "author" ? { author: userId } : { user: userId });
  const list = posts.data?.pages.flatMap((pg) => pg.items) ?? [];
  return (
    <section aria-label={by === "author" ? "Post fatti da te" : "Post che lo riguardano"}>
      {posts.isPending && (
        <div className="grid place-items-center py-10">
          <Spinner className="text-brand-ink" />
        </div>
      )}
      {posts.isError && <ErrorBox error={posts.error} onRetry={() => void posts.refetch()} />}
      {posts.isSuccess && list.length === 0 && !posts.hasNextPage && (
        <EmptyState emoji={empty.emoji} title={empty.title}>
          {empty.text}
        </EmptyState>
      )}
      {list.length > 0 && <PostGrid posts={list} by={by} />}
      <LoadMore hasMore={!!posts.hasNextPage} loading={posts.isFetchingNextPage} onLoad={() => void posts.fetchNextPage()} />
    </section>
  );
}

/**
 * L'andamento dell'aura in questa stagione, il carattere, le persone e i record.
 * Dalla 2.33.0: grafico interattivo con il periodo (7 giorni, 30 giorni, stagione), «Carattere» (etichetta,
 * bilancio, picco, discesa e rimonta, da src/shared/auraStats.ts) e «Persone» (fan numero uno, nemesi solo nel
 * proprio profilo, quanti hanno dato aura).
 */
function AuraTab({ p }: { p: UserProfile }) {
  const [period, setPeriod] = useState<AuraPeriod>("season");
  const [now] = useState(() => Date.now());
  const points = historyForPeriod(p.history, period, now);
  const info = AURA_PERIODS.find((x) => x.value === period)!;
  const ch = auraCharacter(p.history);
  const people = p.people;
  const isMe = p.friendship === "self";
  return (
    <>
      <Section title="Aura nel tempo">
        <div className="rounded-2xl bg-card p-4">
          <AuraChart points={points} caption={info.caption} />
          {p.history.length >= 2 && (
            <div className="mt-4">
              <Segmented label="Periodo del grafico" options={AURA_PERIODS.map((x) => ({ value: x.value, label: x.label }))} value={period} onChange={setPeriod} />
            </div>
          )}
        </div>
      </Section>

      {ch.moves > 0 && (
        <Section title="Carattere">
          <div className="mb-2 flex items-center gap-3 rounded-2xl bg-card p-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-soft text-[1.75rem]" aria-hidden>
              {ch.label.emoji}
            </span>
            <span className="min-w-0">
              <span className="block text-lg leading-tight font-bold">{ch.label.title}</span>
              <span className="block text-sm text-muted">{ch.label.text}</span>
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2 rounded-2xl bg-card p-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">⚖️ Bilancio</span>
                <span className="text-sm text-muted tabular-nums">
                  {ch.ups} in su · {ch.downs} in giù
                </span>
              </div>
              <p className="mt-1 text-[1.375rem] font-extrabold tabular-nums">{ch.positiveShare}% buone vibes</p>
              <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-down" role="img" aria-label={`${ch.positiveShare}% dei movimenti in su`}>
                <span className="h-full rounded-full bg-up" style={{ width: `${ch.positiveShare}%` }} />
              </div>
            </div>
            <StatTile icon="🏔️" label="Picco" value={ch.peak ? formatCompact(ch.peak.total, true) : "—"} tone={ch.peak ? "up" : undefined} sub={ch.peak ? formatDay(ch.peak.t) : "mai sopra lo zero"} title={ch.peak ? formatFull(ch.peak.total, true) : undefined} />
            <StatTile icon="🕳️" label="Punto più basso" value={ch.low ? formatCompact(ch.low.total, true) : "—"} tone={ch.low ? "down" : undefined} sub={ch.low ? formatDay(ch.low.t) : "mai sotto lo zero"} title={ch.low ? formatFull(ch.low.total, true) : undefined} />
            <StatTile icon="🎢" label="Discesa più grande" value={ch.maxDrop === "0" ? "—" : formatCompact(`-${ch.maxDrop}`, true)} tone={ch.maxDrop === "0" ? undefined : "down"} sub="dal massimo in giù" title={formatFull(ch.maxDrop)} />
            <StatTile icon="🔄" label="Rimonta più grande" value={ch.comeback === "0" ? "—" : formatCompact(ch.comeback, true)} tone={ch.comeback === "0" ? undefined : "up"} sub="dal minimo in su" title={formatFull(ch.comeback)} />
          </div>
        </Section>
      )}

      {people && (people.fan || people.nemesis || people.givers > 0) && (
        <Section title="Persone">
          <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
            {people.fan && <PersonRow icon="💜" label="Fan numero uno" person={people.fan} />}
            {isMe && people.nemesis && <PersonRow icon="😈" label="La tua nemesi" person={people.nemesis} />}
            <div className="flex min-h-14 items-center gap-3 px-4 py-3">
              <span className="grid size-8 place-items-center text-[1.375rem]">👥</span>
              <span className="min-w-0 flex-1 font-semibold">{isMe ? "Ti hanno dato aura" : "Gli hanno dato aura"}</span>
              <span className="text-lg font-bold tabular-nums">
                {people.givers} {people.givers === 1 ? "persona" : "persone"}
              </span>
            </div>
          </div>
          {isMe && people.nemesis && <p className="mt-2 px-1 text-sm text-muted">La nemesi la vedi solo tu.</p>}
        </Section>
      )}

      <Section title="Record">
        <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
          {[
            { label: "Miglior guadagno", icon: "🚀", rec: p.bestGain },
            { label: "Peggior perdita", icon: "💀", rec: p.worstLoss },
          ].map(({ label, icon, rec }) =>
            rec ? (
              <Link key={label} to={`/p/${rec.postId}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-fill/60 active:bg-fill" title={formatFull(rec.delta, true)}>
                <span className="grid size-8 place-items-center text-[1.375rem]">{icon}</span>
                <span className="min-w-0 flex-1 font-semibold">{label}</span>
                <AuraNumber value={rec.delta} signed colored className="text-lg" />
                <ChevronRightIcon className="size-5 shrink-0 text-muted" />
              </Link>
            ) : (
              <div key={label} className="flex min-h-14 items-center gap-3 px-4 py-3">
                <span className="grid size-8 place-items-center text-[1.375rem]">{icon}</span>
                <span className="min-w-0 flex-1 font-semibold">{label}</span>
                <span className="text-muted">ancora nessuno</span>
              </div>
            ),
          )}
        </div>
      </Section>
    </>
  );
}

/** Una casella delle statistiche di «Carattere» (dalla 2.33.0). */
function StatTile({ icon, label, value, sub, tone, title }: { icon: string; label: string; value: string; sub: string; tone?: "up" | "down"; title?: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-card p-4" title={title}>
      <p className="truncate text-sm font-semibold text-muted">
        {icon} {label}
      </p>
      <p className={cx("mt-1 truncate text-[1.375rem] font-extrabold tabular-nums", tone === "up" && "text-up-ink", tone === "down" && "text-down-ink")}>{value}</p>
      <p className="truncate text-sm text-muted">{sub}</p>
    </div>
  );
}

/** Fan numero uno o nemesi: la persona e quanta aura ha dato in tutto (dalla 2.33.0). */
function PersonRow({ icon, label, person }: { icon: string; label: string; person: NonNullable<NonNullable<UserProfile["people"]>["fan"]> }) {
  return (
    <Link to={`/u/${person.user.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-fill/60 active:bg-fill" title={formatFull(person.total, true)}>
      <Avatar user={person.user} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted">
          {icon} {label}
        </span>
        <span className="block truncate font-semibold">
          <UserName user={person.user} />
        </span>
      </span>
      <AuraNumber value={person.total} signed colored compact className="text-lg" />
      <ChevronRightIcon className="size-5 shrink-0 text-muted" />
    </Link>
  );
}
