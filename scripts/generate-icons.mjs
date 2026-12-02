// Genera le icone PWA (PNG) a partire da SVG. Uso: npm run icons
// Stile Aura: quadrato scuro (colore del riquadro scuro), anello di luce nel colore brand-light,
// e il simbolo dell'app nel colore scuro. Qui il simbolo è un anello d'aura con un nucleo.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const HERO = "#1d1830"; // = colore del riquadro scuro (viola 18% su quasi nero)
const LIGHT = "#b5a4ff"; // = --color-brand-light

const out = path.join(import.meta.dirname, "..", "public", "icons");
await mkdir(out, { recursive: true });

// Il simbolo: disco di luce, foro scuro e nucleo di luce (l'«aura» intorno a una persona).
const symbol = (scale = 1) => `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <circle cx="256" cy="256" r="150" fill="${LIGHT}"/>
    <circle cx="256" cy="256" r="104" fill="${HERO}"/>
    <circle cx="256" cy="256" r="58" fill="${LIGHT}"/>
  </g>`;

const icon = ({ rounded, scale }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${rounded ? 116 : 0}" fill="${HERO}"/>
  ${symbol(scale)}
</svg>`;

const jobs = [
  ["icon-192.png", icon({ rounded: true, scale: 1 }), 192],
  ["icon-512.png", icon({ rounded: true, scale: 1 }), 512],
  // maskable: senza angoli e con il simbolo nella zona sicura (80%)
  ["maskable-512.png", icon({ rounded: false, scale: 0.78 }), 512],
  // iOS arrotonda da solo e non vuole trasparenza
  ["apple-touch-icon-180.png", icon({ rounded: false, scale: 1 }), 180],
];
for (const [name, svg, size] of jobs) {
  await sharp(Buffer.from(svg)).resize(size, size).flatten({ background: HERO }).png().toFile(path.join(out, name));
  console.log("✓", name);
}

// Badge monocromatico per la barra di stato di Android (solo forma, colore applicato dal sistema).
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="30" fill="none" stroke="#fff" stroke-width="10"/><circle cx="48" cy="48" r="11" fill="#fff"/></svg>`;
await sharp(Buffer.from(badge)).resize(96, 96).png().toFile(path.join(out, "badge-96.png"));
console.log("✓ badge-96.png");

const svgIcon = icon({ rounded: true, scale: 1 });
await writeFile(path.join(out, "icon.svg"), svgIcon);
await writeFile(path.join(import.meta.dirname, "..", "public", "favicon.svg"), svgIcon);
console.log("✓ icon.svg, favicon.svg");
