/**
 * Codice QR disegnato sul dispositivo (dalla 2.37.0, app 0.33.0), senza servizi esterni né librerie: byte, correzione
 * M (15%), versioni 1–3, cioè fino a 42 caratteri. Basta per il link d'invito (33) e tiene pochi moduli, quindi grandi.
 */

/** Per versione: byte di dati e byte di correzione, sempre in un blocco solo. */
const VERSIONS = [
  { data: 16, ec: 10 },
  { data: 28, ec: 16 },
  { data: 44, ec: 26 },
] as const;
export const QR_MAX_BYTES = 42;

// ── Reed-Solomon in GF(256), polinomio 0x11d ──

function mul(a: number, b: number): number {
  let r = 0;
  for (; b; b >>= 1) {
    if (b & 1) r ^= a;
    a = (a << 1) ^ (a & 128 ? 0x11d : 0);
  }
  return r;
}

function errorCorrection(data: readonly number[], count: number): number[] {
  // il generatore è il prodotto di (x − 2^i); il coefficiente più alto, sempre 1, non si scrive
  const gen: number[] = Array(count).fill(0);
  gen[count - 1] = 1;
  let root = 1;
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < count; j++) gen[j] = mul(gen[j]!, root) ^ (gen[j + 1] ?? 0);
    root = mul(root, 2);
  }
  const rest: number[] = Array(count).fill(0);
  for (const b of data) {
    const factor = b ^ rest.shift()!;
    rest.push(0);
    for (let j = 0; j < count; j++) rest[j]! ^= mul(gen[j]!, factor);
  }
  return rest;
}

function codewords(bytes: readonly number[], version: number): number[] {
  const { data, ec } = VERSIONS[version - 1]!;
  // modo byte (0100), lunghezza, contenuto e quattro zeri: i mezzi byte si incastrano sempre
  const nibbles = [4, bytes.length >> 4, bytes.length & 15, ...bytes.flatMap((b) => [b >> 4, b & 15]), 0];
  const out: number[] = [];
  for (let i = 0; i < nibbles.length; i += 2) out.push((nibbles[i]! << 4) | nibbles[i + 1]!);
  for (let pad = 0xec; out.length < data; pad ^= 0xec ^ 0x11) out.push(pad);
  return [...out, ...errorCorrection(out, ec)];
}

const MASKS: ReadonlyArray<(r: number, c: number) => boolean> = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** Quanto un disegno è difficile da leggere (le quattro regole dello standard): si sceglie la maschera più bassa. */
function penalty(m: boolean[][]): number {
  const n = m.length;
  let score = 0;
  let dark = 0;
  const finder = "1011101";
  for (const line of [...m, ...m.map((_, c) => m.map((row) => row[c]!))]) {
    const s = line.map((x) => (x ? "1" : "0")).join("");
    for (const run of s.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    for (let i = 0; i + 11 <= n; i++) {
      const part = s.slice(i, i + 11);
      if (part === `${finder}0000` || part === `0000${finder}`) score += 40;
    }
  }
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (m[r]![c]) dark++;
      if (r && c && m[r]![c] === m[r - 1]![c] && m[r]![c] === m[r]![c - 1] && m[r]![c] === m[r - 1]![c - 1]) score += 3;
    }
  return score + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}

/** I moduli del QR (true = scuro), senza margine. `forcedMask` serve solo ai test. */
export function qrMatrix(text: string, forcedMask?: number): boolean[][] {
  const bytes = (encodeURIComponent(text).match(/%..|./g) ?? []).map((x) => (x.length > 1 ? parseInt(x.slice(1), 16) : x.charCodeAt(0)));
  const version = VERSIONS.findIndex((v) => bytes.length <= v.data - 2) + 1;
  if (version === 0) throw new Error("Testo troppo lungo per il QR");
  const n = 17 + version * 4;
  const m: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const fixed: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const set = (r: number, c: number, on: boolean) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    m[r]![c] = on;
    fixed[r]![c] = true;
  };

  for (let i = 0; i < n; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [r0, c0] of [[3, 3], [3, n - 4], [n - 4, 3]] as const)
    for (let r = -4; r <= 4; r++)
      for (let c = -4; c <= 4; c++) {
        const d = Math.max(Math.abs(r), Math.abs(c));
        set(r0 + r, c0 + c, d !== 2 && d !== 4);
      }
  if (version > 1) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(n - 7 + r, n - 7 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);

  const format = (mask: number) => {
    // la correzione M vale 00, quindi restano i tre bit della maschera
    let rem = mask;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    const bits = ((mask << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((bits >> i) & 1) === 1;
    for (let i = 0; i < 15; i++) {
      // attorno all'occhio in alto a sinistra (saltando la riga e la colonna 6), poi la copia divisa tra gli altri due
      if (i < 8) set(i < 6 ? i : i + 1, 8, bit(i));
      else set(8, i === 8 ? 7 : 14 - i, bit(i));
      if (i < 8) set(8, n - 1 - i, bit(i));
      else set(n - 15 + i, 8, bit(i));
    }
    set(n - 8, 8, true);
  };
  format(0);

  const words = codewords(bytes, version);
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step++)
      for (const c of [right, right - 1]) {
        const r = ((right + 1) & 2) === 0 ? n - 1 - step : step;
        if (fixed[r]![c]) continue;
        m[r]![c] = (((words[i >> 3] ?? 0) >> (7 - (i & 7))) & 1) === 1;
        i++;
      }
  }

  const flip = (mask: number) => {
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!fixed[r]![c] && MASKS[mask]!(r, c)) m[r]![c] = !m[r]![c];
  };
  let best = forcedMask ?? 0;
  if (forcedMask === undefined) {
    let lowest = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      flip(mask);
      format(mask);
      const score = penalty(m);
      if (score < lowest) [lowest, best] = [score, mask];
      flip(mask);
    }
  }
  flip(best);
  format(best);
  return m;
}

/** Margine attorno ai moduli, dentro il riquadro lilla. */
const QUIET = 3;

/**
 * Il QR nello stile dell'app, come tracciati SVG (li leggono sia `Path2D` del canvas sia react-native-svg): moduli
 * tondi che si uniscono ai vicini e occhi arrotondati. `size` è il lato del disegno, margine compreso.
 */
export function qrArt(text: string): { size: number; fill: string; rings: string } {
  const m = qrMatrix(text);
  const n = m.length;
  const eye = (r: number, c: number) => (r < 7 && (c < 7 || c >= n - 7)) || (r >= n - 7 && c < 7);
  const on = (r: number, c: number) => r < n && c < n && m[r]![c]! && !eye(r, c);
  const num = (x: number) => String(Math.round((x + QUIET) * 100) / 100);
  const round = (x: number, y: number, side: number, k: number) => {
    const s = side - 2 * k;
    return `M${num(x + k)} ${num(y)}h${s}a${k} ${k} 0 0 1 ${k} ${k}v${s}a${k} ${k} 0 0 1 ${-k} ${k}h${-s}a${k} ${k} 0 0 1 ${-k} ${-k}v${-s}a${k} ${k} 0 0 1 ${k} ${-k}z`;
  };
  let fill = "";
  let rings = "";
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (!on(r, c)) continue;
      fill += `M${num(c + 0.03)} ${num(r + 0.5)}a.47 .47 0 1 1 .94 0a.47 .47 0 1 1 -.94 0z`;
      // stesso verso dei cerchi: dove si sovrappongono il riempimento resta pieno
      if (on(r, c + 1)) fill += `M${num(c + 0.5)} ${num(r + 0.03)}h1v.94h-1z`;
      if (on(r + 1, c)) fill += `M${num(c + 0.03)} ${num(r + 0.5)}h.94v1h-.94z`;
    }
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]] as const) {
    rings += round(c + 0.5, r + 0.5, 6, 1.9);
    fill += round(c + 2, r + 2, 3, 1);
  }
  return { size: n + 2 * QUIET, fill, rings };
}
