// Genera le icone PWA (PNG) a partire da SVG. Uso: npm run icons
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const out = path.join(import.meta.dirname, "..", "public", "icons");
await mkdir(out, { recursive: true });

// Icona "any": logo con angoli arrotondati.
const logo = (rounded) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx="50%" cy="35%" r="75%">
      <stop offset="0%" stop-color="#2a1745"/><stop offset="100%" stop-color="#0b0712"/>
    </radialGradient>
    <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#c084fc"/><stop offset="100%" stop-color="#7c3aed"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#bg)"/>
  <circle cx="256" cy="256" r="150" fill="none" stroke="url(#ring)" stroke-width="44"/>
  <circle cx="256" cy="256" r="62" fill="#facc15"/>
  <circle cx="256" cy="256" r="100" fill="none" stroke="#facc15" stroke-opacity="0.25" stroke-width="8"/>
</svg>`;

// Maskable: sfondo pieno e logo nella "safe zone" (80% centrale).
// (sfondo a tutta pagina, solo il simbolo rimpicciolito)
const maskable = logo(false).replace(
  /(<circle[\s\S]*)<\/svg>$/,
  '<g transform="translate(256 256) scale(0.72) translate(-256 -256)">$1</g></svg>',
);

const jobs = [
  ["icon-192.png", logo(true), 192],
  ["icon-512.png", logo(true), 512],
  ["maskable-512.png", maskable, 512],
  ["apple-touch-icon-180.png", logo(false), 180], // iOS arrotonda da solo e non vuole trasparenza
];
for (const [name, svg, size] of jobs) {
  await sharp(Buffer.from(svg)).resize(size, size).flatten({ background: "#0b0712" }).png().toFile(path.join(out, name));
  console.log("✓", name);
}
// Badge monocromatico per la barra di stato di Android (solo forma, colore applicato dal sistema).
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="30" fill="none" stroke="#fff" stroke-width="10"/><circle cx="48" cy="48" r="12" fill="#fff"/></svg>`;
await sharp(Buffer.from(badge)).resize(96, 96).png().toFile(path.join(out, "badge-96.png"));
console.log("✓ badge-96.png");
await writeFile(path.join(out, "icon.svg"), logo(true));
console.log("✓ icon.svg");
