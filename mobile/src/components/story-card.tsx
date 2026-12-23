import { qrArt } from "@shared/qr";
import { STORY, storyAura, storyBodySteps, type StoryContent } from "@shared/story";
import { Image } from "expo-image";
import { useEffect, useState, type Ref } from "react";
import { PixelRatio, Text, View, type TextStyle, type ViewInstance } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { authSource, colorFor, initialsOf } from "@/components/ui";
import { font } from "@/theme/colors";

/**
 * Il post come immagine verticale per le storie (dalla 0.33.0), con le stesse misure della webapp. Le misure sono in
 * pixel dell'immagine: la scheda è grande 1080 pixel veri, così la cattura esce nitida senza ingrandirla.
 */
const px = (n: number) => n / PixelRatio.get();
export const STORY_WIDTH = px(STORY.width);
export const STORY_HEIGHT = px(STORY.height);

const C = STORY.color;
const BACKGROUND = [
  ...STORY.glows.map((g) => `radial-gradient(${g.rx * 100}% ${g.ry * 100}% at ${g.x * 100}% ${g.y * 100}%, rgba(${g.rgb}, ${g.alpha}), transparent ${g.end * 100}%)`),
  `linear-gradient(160deg, ${C.from}, ${C.to})`,
].join(", ");

/** Testo dell'immagine: non segue la «Grandezza del testo», né quella del telefono. */
function style(size: number, weight: TextStyle["fontWeight"], { spacing = 0, line = STORY.line, color = C.text }: { spacing?: number; line?: number; color?: string } = {}): TextStyle {
  return { ...font, includeFontPadding: false, fontSize: px(size), fontWeight: weight, letterSpacing: px(spacing * size), lineHeight: px(size * line), color };
}

/** Il racconto: parte grande e scende finché ci sta; all'ultima grandezza si taglia con «…». */
function Body({ text, hasPhoto, onDone }: { text: string; hasPhoto: boolean; onDone: () => void }) {
  const steps = storyBodySteps(hasPhoto);
  const [index, setIndex] = useState(0);
  const step = steps[index]!;
  const last = index === steps.length - 1;
  return (
    <Text
      // iOS non rifà sempre i conti delle righe se cambia solo la grandezza
      key={index}
      allowFontScaling={false}
      numberOfLines={last ? step.lines : undefined}
      onTextLayout={(e) => {
        if (last || e.nativeEvent.lines.length <= step.lines) onDone();
        else setIndex(index + 1);
      }}
      style={[style(step.size, "600", { spacing: -0.022 }), { marginTop: px(STORY.bodyGap) }]}
    >
      {text}
    </Text>
  );
}

function Qr({ url }: { url: string }) {
  const art = qrArt(url);
  const size = px(STORY.qr.size);
  return (
    <View style={{ position: "absolute", right: px(STORY.side), bottom: px(STORY.bottom) }}>
      <Svg width={size} height={size} viewBox={`0 0 ${art.size} ${art.size}`}>
        <Rect width={art.size} height={art.size} rx={STORY.qr.radius} fill={C.accent} />
        <Path d={art.fill} fill={C.ink} />
        <Path d={art.rings} fill="none" stroke={C.ink} strokeWidth={1} />
      </Svg>
    </View>
  );
}

/** `onReady` dice se foto e racconto sono a posto: prima di allora non si cattura niente. */
export function StoryCard({ content, qrUrl, onReady, ref }: { content: StoryContent; qrUrl: string | null; onReady: (ready: boolean) => void; ref?: Ref<ViewInstance> }) {
  const [photo, setPhoto] = useState<"wait" | "ok" | "no">(content.photoUrl ? "wait" : "no");
  const [face, setFace] = useState<"wait" | "ok" | "no">(content.person?.avatarUrl ? "wait" : "no");
  // per quale versione (con o senza foto) il racconto ha trovato la sua grandezza
  const [bodyFor, setBodyFor] = useState<boolean | null>(null);
  const hasPhoto = photo !== "no";
  const ready = photo !== "wait" && face !== "wait" && (!content.body || bodyFor === hasPhoto);
  useEffect(() => onReady(ready), [ready, onReady]);

  const aura = storyAura(content.aura, hasPhoto, !!qrUrl);
  // la riga del numero è più bassa del carattere: su iOS si taglierebbe, quindi la si allarga e si toglie dai margini
  const auraLine = 1.2;
  const extra = px((aura.size * (auraLine - STORY.auraLine)) / 2);
  const avatar = px(STORY.avatar.size);
  const initials = content.person ? initialsOf(content.person.displayName) : "";
  return (
    <View
      ref={ref}
      collapsable={false}
      style={{
        width: STORY_WIDTH,
        height: STORY_HEIGHT,
        paddingHorizontal: px(STORY.side),
        paddingTop: px(STORY.top),
        paddingBottom: px(STORY.bottom),
        backgroundColor: C.to,
        experimental_backgroundImage: BACKGROUND,
      }}
    >
      <Text allowFontScaling={false} style={style(STORY.logo, "900", { spacing: -0.06, line: 1 })}>
        auratracker<Text style={{ color: C.accent }}>.</Text>
      </Text>
      <View style={{ flex: 1, justifyContent: "center" }}>
        {content.photoUrl && hasPhoto ? (
          <Image
            source={authSource(content.photoUrl)}
            onLoad={() => setPhoto("ok")}
            onError={() => setPhoto("no")}
            contentFit="cover"
            style={{ height: px(STORY.photo.height), borderRadius: px(STORY.photo.radius), marginBottom: px(STORY.photo.gap) }}
          />
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: px(STORY.avatar.gap) }}>
          {content.person ? (
            <View style={{ width: avatar, height: avatar, borderRadius: avatar / 2, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colorFor(content.person.id) }}>
              {content.person.avatarUrl && face !== "no" ? (
                <Image source={authSource(content.person.avatarUrl)} onLoad={() => setFace("ok")} onError={() => setFace("no")} contentFit="cover" style={{ width: avatar, height: avatar }} />
              ) : (
                <Text allowFontScaling={false} style={style(initials.length > 1 ? 42 : 50, "800")}>
                  {initials}
                </Text>
              )}
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text allowFontScaling={false} numberOfLines={1} style={style(STORY.title, "700", { spacing: -0.02 })}>
              {content.title}
            </Text>
            <Text allowFontScaling={false} numberOfLines={1} style={[style(STORY.subtitle, "400", { color: C.muted }), { marginTop: px(STORY.subtitleGap) }]}>
              {content.subtitle}
            </Text>
          </View>
        </View>
        {content.body ? <Body key={String(hasPhoto)} text={content.body} hasPhoto={hasPhoto} onDone={() => setBodyFor(hasPhoto)} /> : null}
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          style={[
            style(aura.size, "800", { spacing: -0.035, line: auraLine, color: C[content.tone] }),
            { fontVariant: ["tabular-nums"], marginTop: px(aura.gap) - extra, marginBottom: -extra },
          ]}
        >
          {content.aura}
        </Text>
        <Text allowFontScaling={false} style={[style(STORY.givers.size, "400", { color: C.muted }), { marginTop: px(STORY.givers.gap) }]}>
          {content.givers}
        </Text>
      </View>
      <Text allowFontScaling={false} style={style(STORY.question.size, "700", { spacing: -0.02 })}>
        {STORY.question.text}
      </Text>
      {qrUrl ? <Qr url={qrUrl} /> : null}
    </View>
  );
}
