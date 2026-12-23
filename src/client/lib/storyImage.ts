import { qrArt } from "../../shared/qr";
import { STORY, storyAura, storyBodySteps, type StoryContent } from "../../shared/story";
import { colorFor, initialsOf } from "../components/Avatar";

/**
 * Disegna il post come immagine verticale per le storie (dalla 2.37.0): tutto sul dispositivo, niente passa da altri
 * servizi. Le misure stanno in `src/shared/story.ts`, le stesse dell'app.
 */

const C = STORY.color;

interface TextStyle {
  size: number;
  weight: number;
  /** Spazio tra le lettere, in em. */
  spacing?: number;
  color?: string;
  line?: number;
}

function setStyle(ctx: CanvasRenderingContext2D, family: string, s: TextStyle) {
  ctx.font = `${s.weight} ${s.size}px ${family}`;
  ctx.fillStyle = s.color ?? C.text;
  // i browser vecchi non ce l'hanno: le lettere restano solo un po' più larghe
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${(s.spacing ?? 0) * s.size}px`;
}

/** Scrive una riga con lo stile già scelto; `top` è il bordo alto della riga, come nel CSS. */
function drawLine(ctx: CanvasRenderingContext2D, text: string, x: number, top: number, lineHeight: number) {
  const m = ctx.measureText(text);
  ctx.fillText(text, x, top + (lineHeight + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
  return m.width;
}

const fits = (ctx: CanvasRenderingContext2D, text: string, width: number) => ctx.measureText(text).width <= width;

function ellipsis(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (fits(ctx, text, width)) return text;
  const chars = Array.from(text);
  while (chars.length && !fits(ctx, `${chars.join("").trimEnd()}…`, width)) chars.pop();
  return `${chars.join("").trimEnd()}…`;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const joined = line ? `${line} ${word}` : word;
      if (fits(ctx, joined, width)) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      // una parola più larga della riga si spezza
      for (const ch of Array.from(word)) {
        if (line && !fits(ctx, line + ch, width)) {
          lines.push(line);
          line = "";
        }
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Il racconto alla grandezza più alta che ci sta; se non basta nemmeno la più piccola, si taglia con «…». */
function layoutBody(ctx: CanvasRenderingContext2D, family: string, text: string, hasPhoto: boolean) {
  const steps = storyBodySteps(hasPhoto);
  for (const [i, step] of steps.entries()) {
    const style: TextStyle = { size: step.size, weight: 650, spacing: -0.022 };
    setStyle(ctx, family, style);
    const lines = text ? wrap(ctx, text, STORY.inner) : [];
    if (lines.length <= step.lines) return { style, lines };
    if (i < steps.length - 1) continue;
    const shown = lines.slice(0, step.lines);
    let last = shown.pop()!;
    while (last && !fits(ctx, `${last}…`, STORY.inner)) last = Array.from(last).slice(0, -1).join("");
    return { style, lines: [...shown, `${last.trimEnd()}…`] };
  }
  throw new Error("Nessuna grandezza per il racconto");
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Come `object-fit: cover`. */
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, radius: number) {
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const [dw, dh] = [img.naturalWidth * k, img.naturalHeight * k];
  ctx.save();
  roundedRect(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground(ctx: CanvasRenderingContext2D) {
  const { width: w, height: h } = STORY;
  // 160 gradi, come linear-gradient
  const [dx, dy] = [Math.sin((160 * Math.PI) / 180), -Math.cos((160 * Math.PI) / 180)];
  const half = (w * dx + h * dy) / 2;
  const base = ctx.createLinearGradient(w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half);
  base.addColorStop(0, C.from);
  base.addColorStop(1, C.to);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (const g of STORY.glows) {
    ctx.save();
    ctx.translate(w * g.x, h * g.y);
    ctx.scale(w * g.rx, h * g.ry);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, `rgba(${g.rgb}, ${g.alpha})`);
    glow.addColorStop(g.end, `rgba(${g.rgb}, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawQr(ctx: CanvasRenderingContext2D, url: string) {
  const { size } = STORY.qr;
  const art = qrArt(url);
  ctx.save();
  ctx.translate(STORY.width - STORY.side - size, STORY.height - STORY.bottom - size);
  ctx.scale(size / art.size, size / art.size);
  ctx.fillStyle = C.accent;
  roundedRect(ctx, 0, 0, art.size, art.size, STORY.qr.radius);
  ctx.fill();
  ctx.fillStyle = C.ink;
  ctx.fill(new Path2D(art.fill));
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1;
  ctx.stroke(new Path2D(art.rings));
  ctx.restore();
}

export async function drawStory(content: StoryContent, qrUrl: string | null): Promise<Blob> {
  const [photo, avatar] = await Promise.all([
    content.photoUrl ? loadImage(content.photoUrl) : null,
    content.person?.avatarUrl ? loadImage(content.person.avatarUrl) : null,
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = STORY.width;
  canvas.height = STORY.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas non disponibile");
  const family = getComputedStyle(document.body).fontFamily;
  const x = STORY.side;
  drawBackground(ctx);

  setStyle(ctx, family, { size: STORY.logo, weight: 900, spacing: -0.06 });
  const logo = drawLine(ctx, "auratracker", x, STORY.top, STORY.logo);
  ctx.fillStyle = C.accent;
  drawLine(ctx, ".", x + logo, STORY.top, STORY.logo);

  // il blocco centrale sta in mezzo tra il logo e la domanda: prima si misura, poi si disegna
  const body = layoutBody(ctx, family, content.body, !!photo);
  const bodyLine = body.style.size * STORY.line;
  const aura = storyAura(content.aura, !!photo, !!qrUrl);
  const { avatar: face, givers } = STORY;
  const names = STORY.title * STORY.line + STORY.subtitleGap + STORY.subtitle * STORY.line;
  const head = content.person ? Math.max(face.size, names) : names;
  const blockHeight =
    (photo ? STORY.photo.height + STORY.photo.gap : 0) +
    head +
    (body.lines.length ? STORY.bodyGap + body.lines.length * bodyLine : 0) +
    aura.gap +
    aura.size * STORY.auraLine +
    givers.gap +
    givers.size * STORY.line;
  const questionTop = STORY.height - STORY.bottom - STORY.question.size * STORY.line;
  const areaTop = STORY.top + STORY.logo;
  let y = areaTop + (questionTop - areaTop - blockHeight) / 2;

  if (photo) {
    drawCover(ctx, photo, x, y, STORY.inner, STORY.photo.height, STORY.photo.radius);
    y += STORY.photo.height + STORY.photo.gap;
  }

  let nameX = x;
  if (content.person) {
    const faceY = y + (head - face.size) / 2;
    if (avatar) drawCover(ctx, avatar, x, faceY, face.size, face.size, face.size / 2);
    else {
      ctx.fillStyle = colorFor(content.person.id);
      ctx.beginPath();
      ctx.arc(x + face.size / 2, faceY + face.size / 2, face.size / 2, 0, Math.PI * 2);
      ctx.fill();
      const initials = initialsOf(content.person.displayName);
      setStyle(ctx, family, { size: initials.length > 1 ? 42 : 50, weight: 800 });
      drawLine(ctx, initials, x + (face.size - ctx.measureText(initials).width) / 2, faceY, face.size);
    }
    nameX += face.size + face.gap;
  }
  const nameWidth = STORY.width - STORY.side - nameX;
  let nameY = y + (head - names) / 2;
  setStyle(ctx, family, { size: STORY.title, weight: 750, spacing: -0.02 });
  drawLine(ctx, ellipsis(ctx, content.title, nameWidth), nameX, nameY, STORY.title * STORY.line);
  nameY += STORY.title * STORY.line + STORY.subtitleGap;
  setStyle(ctx, family, { size: STORY.subtitle, weight: 400, color: C.muted });
  drawLine(ctx, ellipsis(ctx, content.subtitle, nameWidth), nameX, nameY, STORY.subtitle * STORY.line);
  y += head;

  if (body.lines.length) {
    y += STORY.bodyGap;
    setStyle(ctx, family, body.style);
    for (const line of body.lines) {
      drawLine(ctx, line, x, y, bodyLine);
      y += bodyLine;
    }
  }

  y += aura.gap;
  setStyle(ctx, family, { size: aura.size, weight: 850, spacing: -0.035, color: C[content.tone] });
  drawLine(ctx, content.aura, x, y, aura.size * STORY.auraLine);
  y += aura.size * STORY.auraLine + givers.gap;
  setStyle(ctx, family, { size: givers.size, weight: 400, color: C.muted });
  drawLine(ctx, content.givers, x, y, givers.size * STORY.line);

  setStyle(ctx, family, { size: STORY.question.size, weight: 750, spacing: -0.02 });
  drawLine(ctx, STORY.question.text, x, questionTop, STORY.question.size * STORY.line);
  if (qrUrl) drawQr(ctx, qrUrl);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("immagine vuota"))), "image/png"));
}
