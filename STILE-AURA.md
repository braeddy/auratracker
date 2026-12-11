# Stile Aura — linee guida di design della linea Aura

Linee guida comuni a tutte le app della linea **Aura** (aura + nome: per esempio «auranote», «auraspesa»): **Liquid Glass come in iOS 26, calmo, premium e semplice da usare a tutte le età**. Ogni app della linea ha lo stesso stile e si distingue per due cose sole: il **colore primario** e il **simbolo nell'icona** (sezione 4). Sono scritte per React + Tailwind 4, ma le regole valgono con qualsiasi tecnologia: dove c'è una classe Tailwind c'è anche il CSS che fa.

Il **colore primario si cambia in un punto solo** (sezione 2): pulsanti, vetro colorato, sfondo, riquadro scuro, icona dell'app e focus lo seguono da soli.

---

## 1. I principi (da leggere prima di tutto)

1. **Contenuti pieni, vetro solo su quello che galleggia.** Schede, elenchi e moduli sono riquadri pieni e calmi (`bg-card`), senza bordi né ombre. Di vetro sono solo le cose sopra i contenuti: barra in alto, capsula in basso, pulsanti tondi, avvisi, «Annulla». **Mai vetro su un riquadro di contenuto.**
2. **Un solo oggetto scuro per pagina.** In cima alla pagina principale c'è un riquadro scuro con una luce colorata dentro (`hero-surface`): è il cuore della schermata, con il numero più importante. Tutto il resto è chiaro.
3. **Sfondo con una sfumatura tenue e ferma.** Tre macchie di colore sfocate su un fondo quasi bianco. Restano ferme mentre i contenuti scorrono, così il vetro ha qualcosa da mostrare.
4. **Ogni informazione in un posto solo.** Niente doppioni e niente frasi che spiegano quello che si vede già. I dettagli si aprono a richiesta.
5. **Un'azione principale per schermata.** Un solo pulsante verde (o del tuo colore primario) di vetro colorato: «Aggiungi», «Salva». Le scelte attive (chip, selettori) sono colore pieno, senza vetro.
6. **Accessibile per davvero:**
   - testo normale 16px, mai sotto i 14px;
   - tocchi di almeno 44px;
   - grigio con contrasto 7:1;
   - tutte le misure in `rem`, così l'opzione «grandezza del testo» ingrandisce tutto;
   - il vetro diventa pieno con «Riduci trasparenza»;
   - niente animazioni con «Riduci movimento».
7. **Niente conferme per le azioni rapide.** L'azione si fa subito e compare «Annulla» per qualche secondo.
8. **Morbido:**
   - angoli grandi e concentrici;
   - pulsanti a pillola;
   - movimento a molla leggera, che supera di poco e torna.

---

## 2. Colori — come cambiare il primario

### 2.1 Cosa cambi tu

Scegli **tre valori** e scrivili in `@theme` (chiaro) e in `[data-tema='scuro']` (scuro):

| Token | A cosa serve | Regola |
|---|---|---|
| `--color-brand` | pulsanti principali, interruttori accesi, chip attivi, barra di avanzamento | contrasto **≥ 4,5:1 con il bianco** (ci va sopra testo bianco) |
| `--color-brand-ink` | testo e link del colore primario su fondo chiaro | contrasto **≥ 4,5:1 con `--color-card`** |
| `--color-brand-light` | la luce nel riquadro scuro, la moneta dell'icona, `brand-ink` nel tema scuro | chiaro e acceso, si legge su fondo quasi nero |

Gli altri valori si ricavano da questi con `color-mix`. Se una tonalità ricavata non ti convince, scrivila a mano: vince sempre il valore scritto.

Palette già pronte (tutte controllate con il bianco):

| Nome | `brand` | `brand-ink` | `brand-light` |
|---|---|---|---|
| Verde (quello di partenza) | `#00855a` | `#006a46` | `#34e0a3` |
| Blu | `#1f63d6` | `#164fb0` | `#7fb2ff` |
| Viola | `#6b4fd8` | `#5338b8` | `#b5a4ff` |
| Corallo | `#c2410c` | `#9a3412` | `#ffa274` |
| Petrolio | `#00787a` | `#005f61` | `#4fd9d6` |
| Grafite (monocromo) | `#2b3340` | `#1f2630` | `#9fb0c8` |

> Il colore primario è riservato alle **azioni**. Se l'app ha un «linguaggio dei colori» (per esempio: azzurro = entrate, arancione = uscite, viola = persone), il primario non deve coincidere con uno di quei colori. Se coincide, sposta quello del linguaggio.

### 2.2 Il blocco da incollare (`src/index.css`)

```css
@import "tailwindcss";

@theme {
  /* un carattere solo: San Francisco arrotondato su iPhone e Mac, altrove il sans del sistema */
  --font-sans: ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;

  /* angoli morbidi come iOS 26 */
  --radius-xl: 1rem;      /* campi, avvisi */
  --radius-2xl: 1.5rem;   /* riquadri */
  --radius-3xl: 2rem;     /* riquadro scuro, fogli, barra laterale */

  /* ===== COLORE PRIMARIO: cambia solo queste tre righe (e le tre del tema scuro) ===== */
  --color-brand: #00855a;
  --color-brand-ink: #006a46;
  --color-brand-light: #34e0a3;
  /* ricavati */
  --color-brand-strong: color-mix(in oklab, var(--color-brand) 84%, black);
  --color-brand-soft: color-mix(in oklab, var(--color-brand) 14%, white);

  /* neutri, con un filo del primario dentro: così tutto «sta insieme» */
  --color-canvas: color-mix(in oklab, var(--color-brand) 4%, #eef0ef);
  --color-card: #ffffff;
  --color-field: #ffffff;
  --color-ink: color-mix(in oklab, var(--color-brand) 10%, #111a16);
  --color-muted: #4a5751;          /* 7:1 sul bianco: non schiarirlo */
  --color-line: #e6e9e5;
  --color-fill: #eef1ed;
  --color-fill-strong: #dfe4df;
  --color-thumb: #ffffff;          /* la pillola che scivola nei selettori */

  /* app installata su iPhone (iOS 26): la barra in alto è sempre piena, senza velo. Così WebKit estende
     il suo colore sotto la striscia dell'ora invece di disegnare la sua sfocatura su logo e pulsanti */
  @media (display-mode: standalone) {
    .edge-top { background-color: var(--wall-base); }
    .edge-top::before { display: none; }
    .edge-top[data-scrolled] { box-shadow: 0 1px 0 var(--color-line); }
  }

  /* il riquadro scuro: testo bianco vero, numeri colorati */
  --color-hero: color-mix(in oklab, var(--color-brand) 18%, #0c1411);
  --color-hero-accent: var(--color-brand-light);
  --color-hero-warn: #ff7a45;

  /* stati: sempre con un'icona e una parola, mai solo il colore */
  --color-good: #0ca30c;  --color-good-ink: #006300;  --color-good-soft: #e7f5ea;
  --color-warn: #fab219;  --color-warn-ink: #8a5a00;  --color-warn-soft: #fdf4e3;
  --color-bad: #d03b3b;   --color-bad-ink: #a32020;   --color-bad-soft: #fdeaea;
  --color-info-soft: #e7f2fb; --color-info-ink: #0b5c8a;

  /* movimento */
  --ease-spring: cubic-bezier(0.32, 1.15, 0.52, 1);  /* supera di poco e torna */
  --ease-soft: cubic-bezier(0.22, 1, 0.36, 1);       /* uscite e dissolvenze */
}

/* ingredienti di sfondo e vetro: non si usano come classi */
:root {
  --wall-base: var(--color-canvas);
  --wall-a: color-mix(in srgb, var(--color-brand-light) 30%, transparent);  /* in alto a sinistra: il primario */
  --wall-b: rgba(42, 120, 214, 0.17);                                        /* in alto a destra: un azzurro freddo */
  --wall-c: rgba(222, 214, 186, 0.38);                                       /* in basso: un sabbia caldo */

  --glass-bg: rgba(255, 255, 255, 0.7);
  --glass-bg-strong: rgba(255, 255, 255, 0.82);
  --glass-sheen: rgba(255, 255, 255, 0.28);
  --glass-edge: rgba(255, 255, 255, 0.85);
  --glass-rim: rgba(255, 255, 255, 0.45);
  --glass-line: rgba(18, 32, 26, 0.07);
  --glass-shadow: 0 12px 32px -12px rgba(14, 40, 30, 0.28), 0 2px 8px -2px rgba(14, 40, 30, 0.08);
  --glass-blur: blur(24px) saturate(1.8);
  --edge-tint: var(--wall-base);

  /* la barra in basso galleggia sopra la linea Home dell'iPhone */
  --tabbar-bottom: max(0.75rem, calc(env(safe-area-inset-bottom) - 0.5rem));
}

/* tema scuro: stessi nomi, valori diversi (data-tema="scuro" su <html>) */
[data-tema='scuro'] {
  --color-brand-ink: var(--color-brand-light);   /* su fondo scuro il testo del primario è quello chiaro */
  --color-brand-soft: color-mix(in oklab, var(--color-brand) 28%, #0b100e);

  --color-canvas: color-mix(in oklab, var(--color-brand) 4%, #0b0f0d);
  --color-card: #161c19;
  --color-field: #171d1a;
  --color-ink: #eaefec;
  --color-muted: #a9b4ae;
  --color-line: #29312d;
  --color-fill: #1e2522;
  --color-fill-strong: #2a332f;
  --color-thumb: #3a4541;

  --color-good: #34c759; --color-good-ink: #5fd97f; --color-good-soft: #15301f;
  --color-warn-ink: #f5bd4a; --color-warn-soft: #322713;
  --color-bad: #e05c5c; --color-bad-ink: #ff938b; --color-bad-soft: #3a1e1e;
  --color-info-soft: #112a3b; --color-info-ink: #7cc7ee;

  --wall-a: color-mix(in srgb, var(--color-brand) 22%, transparent);
  --wall-b: rgba(40, 100, 200, 0.16);
  --wall-c: transparent;

  --glass-bg: rgba(38, 46, 43, 0.66);
  --glass-bg-strong: rgba(36, 44, 41, 0.84);
  --glass-sheen: rgba(255, 255, 255, 0.07);
  --glass-edge: rgba(255, 255, 255, 0.17);
  --glass-rim: rgba(255, 255, 255, 0.07);
  --glass-line: rgba(0, 0, 0, 0.35);
  --glass-shadow: 0 14px 36px -12px rgba(0, 0, 0, 0.7), 0 2px 8px -2px rgba(0, 0, 0, 0.4);
  color-scheme: dark;
}
```

**Regola d'oro nei componenti: mai colori fissi.** Niente `bg-white`: c'è `bg-card`. Niente `bg-red-50`: c'è `bg-bad-soft`. Niente `#00855a` scritto a mano: c'è `bg-brand`. Così il tema scuro e il cambio di primario funzionano da soli. Fa eccezione il riquadro scuro (`hero-surface`), che è scuro in tutti e due i temi: lì dentro `text-white` va bene.

### 2.3 Grigi e testo

| Uso | Classe |
|---|---|
| Testo normale | `text-ink` (eredità del body) |
| Testo secondario, dettagli, didascalie | `text-muted`, mai `opacity-50` |
| Fondo leggero di pulsanti secondari e chip spenti | `bg-ink/[.07]` (hover `bg-ink/10`) |
| Righe che si toccano: hover / premuto | `hover:bg-fill/60 active:bg-fill` |
| Divisori dentro un riquadro | `divide-y divide-line` |

---

## 3. Sfondo, vetro, riquadro scuro

### 3.1 La sfumatura di sfondo

```css
@layer base {
  html { background: var(--wall-base); -webkit-text-size-adjust: 100%; }
  /* il body resta trasparente, altrimenti coprirebbe la sfumatura */
  body {
    background: transparent;
    color: var(--color-ink);
    caret-color: var(--color-brand);
    -webkit-tap-highlight-color: transparent;
    overscroll-behavior-y: none;
  }
  body::before {
    content: ''; position: fixed; inset: 0; z-index: -1; pointer-events: none;
    background:
      radial-gradient(70% 45% at 0% 0%,   var(--wall-a), transparent 70%),
      radial-gradient(65% 40% at 100% 4%, var(--wall-b), transparent 72%),
      radial-gradient(80% 45% at 50% 100%, var(--wall-c), transparent 70%),
      var(--wall-base);
  }
  /* app installata su iPhone: la striscia dell'ora è di colore pieno (theme-color = --wall-base).
     In alto lo sfondo resta uniforme dello stesso colore, la tinta calda solo in basso: una fascia
     che sfuma sopra le macchie (la versione fino alla 1.6.1) si vedeva passare dietro logo e titolo */
  @media (display-mode: standalone) {
    body::before {
      background:
        radial-gradient(80% 45% at 50% 100%, var(--wall-c), transparent 70%),
        var(--wall-base);
    }
  }
  /* app installata su iPhone (iOS 26, dalla 1.6.4): il sistema sfoca la fascia sotto l'ora;
     la lasciamo vuota (20px di sfondo pieno, dalla 1.6.7) e logo, titoli e pulsanti partono sotto. pt-safe la somma */
  @media (display-mode: standalone) {
    @supports (-webkit-touch-callout: none) {
      :root { --top-clear: 20px; }
    }
  }
  ::selection { background: color-mix(in srgb, var(--color-brand) 24%, transparent); }
  :focus-visible { outline: 2.5px solid var(--color-brand-ink); outline-offset: 2px; }
  input { font-variant-numeric: tabular-nums; }
}
#root { display: flex; min-height: 100dvh; flex-direction: column; isolation: isolate; }
```

### 3.2 Le classi del vetro

```css
@layer components {
  /* vetro normale: barre, pulsanti tondi, menu, barra laterale */
  .glass, .glass-strong {
    background: linear-gradient(180deg, var(--glass-sheen), transparent 55%), var(--glass-bg);
    -webkit-backdrop-filter: var(--glass-blur);
    backdrop-filter: var(--glass-blur);
    box-shadow:
      inset 0 1px 0 var(--glass-edge),      /* luce sul bordo in alto */
      inset 0 0 0 1px var(--glass-rim),     /* bordo interno chiaro */
      0 0 0 0.5px var(--glass-line),        /* filo esterno */
      var(--glass-shadow);                  /* ombra morbida */
  }
  /* più coprente: capsula in basso, avvisi, «Annulla» (sotto c'è testo da non confondere) */
  .glass-strong {
    background: linear-gradient(180deg, var(--glass-sheen), transparent 40%), var(--glass-bg-strong);
  }

  /* vetro colorato del primario: SOLO per le azioni principali */
  .glass-tint {
    color: #fff;
    background: linear-gradient(180deg,
      color-mix(in oklab, var(--color-brand) 86%, white) 0%,
      var(--color-brand) 50%,
      var(--color-brand-strong) 100%);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.42),
      inset 0 -1px 0 rgba(0, 0, 0, 0.14),
      0 10px 22px -10px color-mix(in srgb, var(--color-brand-strong) 70%, transparent),
      0 2px 6px -2px color-mix(in srgb, var(--color-brand-strong) 35%, transparent);
  }

  /* il velo sotto le barre: i contenuti che ci passano sotto sfumano invece di tagliarsi */
  .edge-top, .edge-bottom { isolation: isolate; }
  .edge-top::before, .edge-bottom::before {
    content: ''; position: absolute; z-index: -1; pointer-events: none;
  }
  /* in alto niente backdrop-filter: su iPhone lasciava un alone sfocato su logo e pulsanti,
     anche a opacità 0. Tinta piena per tutta la barra, sfuma solo nei 1,5rem sotto. */
  .edge-top::before {
    inset: 0 0 -1.5rem 0;
    visibility: hidden; opacity: 0;                          /* compare solo quando si scorre */
    transition: opacity .25s var(--ease-soft), visibility 0s linear .25s;
    background: linear-gradient(to bottom, var(--edge-tint) calc(100% - 1.5rem), transparent);
  }
  .edge-top[data-scrolled]::before { visibility: visible; opacity: 1; transition: opacity .25s var(--ease-soft); }
  .edge-bottom::before {
    inset: -1.5rem 0 0 0;
    -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
    background: linear-gradient(to top, color-mix(in srgb, var(--wall-base) 92%, transparent) 25%, transparent);
    -webkit-mask-image: linear-gradient(to top, #000 40%, transparent);
            mask-image: linear-gradient(to top, #000 40%, transparent);
  }
}
```

**Quale vetro dove:**

| Oggetto | Classe |
|---|---|
| Pulsanti tondi della barra in alto (indietro, chiudi, profilo) | `glass` |
| Barra laterale del computer | `glass` |
| Capsula delle sezioni in basso | `glass-strong` |
| Avvisi e «Annulla» | `glass-strong` |
| Aggiungi, Salva, pulsante principale di un modulo | `glass-tint` |
| Chip, segmenti e opzioni **attive** | `bg-brand text-white`, pieno: niente vetro, niente ombra |
| Riquadri, elenchi, moduli | `bg-card`, mai vetro |

### 3.3 Quando il vetro torna pieno (obbligatorio)

```css
@layer components {
  /* interruttore «Effetto vetro» spento nell'app */
  [data-vetro='no'] :is(.glass, .glass-strong) {
    background: var(--color-card);
    -webkit-backdrop-filter: none; backdrop-filter: none;
    box-shadow: 0 0 0 1px var(--color-line), 0 6px 18px -10px rgba(0,0,0,.25);
  }
  [data-vetro='no'] :is(.edge-top, .edge-bottom)::before {
    -webkit-backdrop-filter: none; backdrop-filter: none;
    -webkit-mask-image: none; mask-image: none;
    background: var(--wall-base);
  }
  [data-vetro='no'] .edge-bottom::before { background: transparent; }
  [data-vetro='no'] .edge-top::before { inset: 0; }

  /* «Riduci trasparenza»: stesse regole di data-vetro='no' */
  @media (prefers-reduced-transparency: reduce) { /* …ripeti le quattro regole qui sopra senza [data-vetro='no'] */ }

  /* «Aumenta contrasto»: superfici piene e bordo netto */
  @media (prefers-contrast: more) {
    :is(.glass, .glass-strong) {
      background: var(--color-card);
      -webkit-backdrop-filter: none; backdrop-filter: none;
      box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--color-ink) 45%, transparent);
    }
  }

  /* browser che non sanno sfocare */
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    :is(.glass, .glass-strong) { background: var(--color-card); }
    .edge-top::before { background: var(--color-canvas); }
  }
}
```

**Android:** Chrome su Android ricalcola la sfocatura a ogni movimento del dito, e sui telefoni medi l'app si blocca per qualche secondo. Lì il vetro **parte spento** e chi lo vuole lo riaccende. La scelta salvata vale sempre più del valore di base.

```ts
const key = 'aura-vetro'
export const glassByDefault = (ua = navigator.userAgent) => !/Android/i.test(ua)
export const getGlass = () => { const s = localStorage.getItem(key); return s ? s !== 'no' : glassByDefault() }
export const applyGlass = (on = getGlass()) => { document.documentElement.dataset.vetro = on ? 'si' : 'no' }
export const setGlass = (on: boolean) => { localStorage.setItem(key, on ? 'si' : 'no'); applyGlass(on) }
export const systemNoGlass = () => matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more)').matches
```

`applyGlass()` va chiamata prima del primo disegno, in `main.tsx`. Se `systemNoGlass()` è vero, l'interruttore appare spento e una riga dice perché.

### 3.4 Il riquadro scuro (`hero-surface`)

È un oggetto scuro con una luce dentro, non un rettangolo colorato. Uno solo per pagina, in cima.

```css
@layer components {
  .hero-surface {
    --glow-a: color-mix(in srgb, var(--color-brand-light) 34%, transparent);  /* luce in alto a destra */
    --glow-b: rgba(42, 120, 214, 0.22);                                        /* riflesso freddo in basso a sinistra */
    --hero-from: color-mix(in oklab, var(--color-brand) 22%, #101a16);
    --hero-to:   color-mix(in oklab, var(--color-brand) 10%, #0b130f);
    color: #fff;
    background:
      radial-gradient(110% 85% at 100% 0%, var(--glow-a), transparent 58%),
      radial-gradient(90% 75% at 0% 100%, var(--glow-b), transparent 62%),
      linear-gradient(160deg, var(--hero-from), var(--hero-to));
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.16),
      inset 0 0 0 1px rgba(255,255,255,.06),
      0 3px 8px -4px rgba(6,40,27,.35);
  }
  /* variante per un'altra area dell'app (per esempio le pagine condivise con altre persone), con un'altra luce */
  .hero-alt {
    --glow-a: rgba(150, 136, 255, 0.42);
    --glow-b: rgba(232, 123, 164, 0.2);
    --hero-from: #2c2366;
    --hero-to: #17123a;
  }
}
```

**Come si compone:** `<section class="hero-surface rounded-3xl p-5 pt-6">`, con dentro:

1. un'etichetta piccola: `text-base text-white/75`;
2. **il numero enorme**: `text-[min(3.75rem,15vw)] leading-[0.95] font-extrabold tracking-[-0.035em] tabular-nums`;
3. una riga di confronto: `text-white/75` con la cifra in `font-semibold text-white`;
4. la **barra a tubo**: `h-3 rounded-full bg-white/12`, riempita con `bg-hero-accent` (o `bg-hero-warn` oltre il limite), animata con `animate-[fill-in_1s_var(--ease-spring)] origin-left` (vedi sezione 9);
5. in fondo, se servono, 2 o 3 **pulsanti scorciatoia**: icona sopra il nome, `bg-white/10 hover:bg-white/15 rounded-2xl min-h-16 text-sm font-semibold`. Al massimo 3 per riga; con 4 vanno 2 + 2, con 5 vanno 3 + 2.

---

## 4. Tipografia

**Un carattere solo:** `ui-rounded` (il San Francisco arrotondato di Apple), con ripiego sul sans del sistema. Niente font da scaricare (provati e scartati per i numeri dell'aura: Bangers e Unbounded, 1.4.2–1.4.3). Gerarchia fatta con peso e dimensione, non con caratteri diversi.

**L'aura è sempre verde se positiva e rossa se negativa**, anche dentro `hero-surface`: lì `--color-up-ink` e `--color-down-ink` sono ridefiniti più chiari, quindi basta `AuraNumber colored` (mai `text-white`).

| Ruolo | Classi | Note |
|---|---|---|
| Numero eroe | `text-[min(3.75rem,15vw)] leading-[0.95] font-extrabold tracking-[-0.035em] tabular-nums` | uno per pagina |
| Titolo grande di sezione | `text-[2.125rem] leading-tight font-extrabold tracking-[-0.025em] text-balance` | sotto la barra, a sinistra |
| Numero secondario | `text-[1.75rem] font-extrabold tracking-[-0.025em] tabular-nums` | |
| Titolo nella barra | `text-[1.0625rem] font-semibold` (17px, come iOS) | centrato |
| Titolo di sezione della pagina | `text-lg leading-tight font-bold` | sta **fuori** dal riquadro, `px-1 pb-2` |
| Testo normale | `text-base` (16px) | mai meno nei campi: iPhone ingrandisce la pagina |
| Nome di una riga | `text-base font-semibold` | |
| Dettaglio, didascalia | `text-sm text-muted` (14px) | il minimo |
| Link testuale | `text-[0.9375rem] font-semibold text-brand-ink` | «Tutti», «Vedi» |
| Etichette della capsula in basso | `text-[11px] font-semibold tracking-[-0.01em]` | l'unica misura in px, così i nomi non escono con il testo grande |

Regole:
- **Cifre sempre `tabular-nums`**, così gli importi si incolonnano.
- **Tutto in `rem`.** La «Grandezza del testo» cambia `font-size` di `<html>` e scala l'intera app: 87,5%, 100%, 112,5% e 125%.
- Le righe con testo lungo **vanno a capo** (`break-words`), non si troncano. Si tronca solo dove lo spazio è fisso (barra, capsula).
- I titoli di sezione non hanno icona.

### Il logo

**Icona dell'app:** un quadrato arrotondato scuro (lo stesso colore del riquadro scuro), con dentro un simbolo semplice e pieno nel colore `brand-light`, più un segno del colore scuro sopra. **Il quadrato scuro e la forma sono uguali per tutta la linea Aura; cambia solo il simbolo**, che racconta l'app. L'esempio qui sotto è un anello di luce (l'«aura»), da sostituire con il simbolo dell'app:

```svg
<svg viewBox="0 0 512 512">
  <rect width="512" height="512" rx="116" fill="#14231d"/>            <!-- = colore hero -->
  <circle cx="256" cy="256" r="150" fill="#3ad6a0"/>                   <!-- = brand-light -->
  <circle cx="256" cy="256" r="72" fill="#14231d"/>                     <!-- il simbolo dell'app, nel colore scuro -->
</svg>
```

Raggio `rx="116"` su 512 (circa 22,6%): la forma delle icone iOS. Il simbolo occupa circa il 60% del lato e i tratti sono spessi e arrotondati. Per la versione «maskable» di Android, lo stesso disegno senza angoli e con il simbolo più piccolo (zona sicura dell'80%).

**Il nome scritto (wordmark):** «aura» e il nome dell'app attaccati, tutto minuscolo, nello stesso carattere dell'app, **peso massimo e molto stretto**, con un **punto finale del colore primario** come firma.

```tsx
export function Wordmark({ name, className = '' }: { name: string; className?: string }) {
  return (
    <span className={`font-black leading-none tracking-[-0.06em] ${className}`}>
      {name}<span className="text-brand-ink">.</span>
    </span>
  )
}
// barra laterale: <Wordmark name="auranote" className="text-[1.875rem]" />
// pagina «Informazioni»: icona size-16 sopra, wordmark text-2xl, versione text-sm text-muted
```

---

## 5. Superfici: riquadri, sezioni, righe

### 5.1 Riquadro (`Card`)

`rounded-2xl bg-card p-4`: niente bordo, niente ombra. Sullo sfondo sfumato basta il bianco pieno a staccarlo.

### 5.2 Sezione con titolo (`Widget`)

Il titolo sta **fuori** dal riquadro, sullo sfondo; il contenuto sta dentro.

```tsx
<section className="mb-6 break-inside-avoid">
  <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
    <h2 className="min-w-0 text-lg leading-tight font-bold">Titolo</h2>
    <Link className="shrink-0 py-1 text-[0.9375rem] font-semibold text-brand-ink">Tutti</Link>
  </div>
  <div className="rounded-2xl bg-card p-4">…</div>   {/* per un elenco a filo: overflow-hidden e niente p-4 */}
</section>
```

Spazio tra le sezioni: `mb-6`. Sui computer le sezioni vanno in colonne (`columns-2 gap-6`, da cui `break-inside-avoid`).

### 5.3 Elenco di righe (stile Impostazioni di iOS)

```tsx
<div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
  <a className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-base hover:bg-fill/60 active:bg-fill">
    <span className="grid size-8 place-items-center text-[1.375rem]">🏠</span>        {/* emoji o icona, senza piastrina */}
    <span className="min-w-0 flex-1">
      <span className="block font-semibold break-words">Nome</span>
      <span className="block text-sm text-muted">Dettaglio</span>
    </span>
    <span className="shrink-0 text-muted tabular-nums">valore</span>
    <ChevronRight className="size-5 shrink-0 text-muted" />
  </a>
</div>
```

- Riga alta almeno **56px** (`min-h-14`).
- Azioni a destra: pulsanti tondi `size-11 rounded-full text-muted hover:bg-fill` con un'icona `size-5` (matita, occhio…).
- In fondo a un elenco, «+ Nuovo»: riga `min-h-12 font-semibold text-brand-ink` con l'icona `Plus`.
- **Trascinare a sinistra per eliminare:**
  - poco: la riga resta aperta su «Elimina» (rosso);
  - oltre metà della riga: elimina subito, con «Annulla».

  Il pulsante resta raggiungibile anche da tastiera e con VoiceOver.

### 5.4 Piastrine delle icone (`IconTile`)

Ogni cosa ha **un'icona sola** in tutta l'app, decisa in un unico file. La gerarchia delle icone:

1. **Azione principale:** cerchio `glass-tint`.
2. **Sezioni della navigazione:** icona e nome.
3. **Righe degli elenchi:** emoji o icona semplice **senza piastrina** (`size-8`, icona 22px).
4. **Azioni secondarie:** icona semplice in grigio.

Le piastrine colorate (`size-11 rounded-xl bg-*-soft text-*-ink`) servono solo dove il colore ha un significato. Negli stati vuoti c'è la piastrina grande `size-14 rounded-2xl`. Icone [lucide](https://lucide.dev) con `strokeWidth={2.2}` (2,4 per la sezione attiva, 2,6 per il «+»).

### 5.5 Avvisi ed errori

| Cosa | Classi | Contenuto |
|---|---|---|
| Avviso | `flex gap-3 rounded-xl bg-brand-soft p-3` (o `bg-warn-soft`) | icona `Info` `size-5 text-brand-ink` e testo |
| Errore | `rounded-xl bg-bad-soft p-3 text-bad-ink`, con `role="alert"` | la frase dell'errore |
| Stato vuoto | colonna centrata, `py-10` | piastrina grande, titolo `text-lg font-bold`, una frase `text-muted max-w-sm` |

---

## 6. Controlli

### 6.1 Pulsanti (sempre a pillola)

```ts
const base = 'inline-flex items-center justify-center gap-2 text-center leading-tight font-semibold ' +
  'transition-[transform,background-color,filter] duration-300 ease-spring active:scale-[.97] ' +
  'disabled:pointer-events-none disabled:opacity-50'
const sizes = { md: 'min-h-13 rounded-full px-6 py-2 text-lg', sm: 'min-h-11 rounded-full px-4 py-1.5 text-base' }
const variants = {
  primary:   'glass-tint hover:brightness-105',                     // l'azione della schermata
  secondary: 'bg-ink/[.07] text-ink hover:bg-ink/10',               // Annulla, azioni alternative
  dark:      'bg-ink text-canvas active:opacity-90',                // raro: forte ma non primario
  danger:    'bg-bad-soft text-bad-ink',                            // Elimina
}
```

- Mentre lavora, il pulsante mostra una rotellina (`LoaderCircle animate-spin`) ed è disattivato.
- **Un solo «Salva» per modulo**, in alto a destra nella barra: `glass-tint min-h-11 rounded-full px-5 text-base font-semibold active:scale-95`. Resta raggiungibile anche con la tastiera aperta.
- Due pulsanti affiancati (Annulla | Crea): `grid grid-cols-2 gap-2`.

### 6.2 Campi

```ts
const input = 'h-12 w-full rounded-xl border border-line bg-field px-4 text-base outline-none transition ' +
              'focus:border-brand focus:ring-2 focus:ring-brand/20'
```

- Etichetta **sopra** il campo: `mb-1.5 block text-base font-semibold`.
- Suggerimento sotto: `mt-1.5 text-sm text-muted`, collegato con `aria-describedby`.
- **Importi:**
  - attributi `inputMode="decimal"` e `autoComplete="off"`;
  - simbolo € a destra in `text-muted`;
  - tutta la riga del campo dentro il `<label>`, così si tocca facilmente.
- **Importo eroe** nei moduli: `h-16 rounded-2xl bg-card text-center text-[2rem] font-extrabold tabular-nums focus:ring-2 focus:ring-brand/30`.
- I campi sono alti 16px di testo, mai meno: sotto i 16px iPhone ingrandisce la pagina.

### 6.3 Interruttore (come iOS, 51 × 31)

```tsx
<label className="flex cursor-pointer items-center gap-3 py-1">
  <span className="min-w-0 flex-1"><span className="block font-semibold">Etichetta</span></span>
  <input type="checkbox" className="peer sr-only" />
  <span aria-hidden className="relative h-[31px] w-[51px] shrink-0 rounded-full bg-fill-strong transition-colors duration-300
    peer-checked:bg-brand after:absolute after:top-[2px] after:left-[2px] after:size-[27px] after:rounded-full after:bg-white
    after:shadow-[0_2px_6px_rgba(0,0,0,.18),0_0_0_.5px_rgba(0,0,0,.06)] after:transition-transform after:duration-300
    after:ease-spring peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-ink" />
</label>
```

### 6.4 Selettore a segmenti (la pillola che scivola)

- Contenitore: `relative flex rounded-full bg-ink/[.07] p-1`, con `role="radiogroup"`.
- **La pillola** è un `<span>` assoluto: `inset-y-1 left-1 rounded-full bg-thumb shadow-[0_1px_2px_rgba(0,0,0,.1),0_4px_12px_-4px_rgba(0,0,0,.16)] transition-transform duration-500 ease-spring`, con `width: calc((100% - .5rem) / N)` e `transform: translateX(i * 100%)`.
- Le opzioni: `relative min-h-10 flex-1 basis-0 rounded-full font-semibold`, `text-ink` se scelta e `text-muted` se no.

### 6.5 Chip

`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-base font-medium active:scale-95`

| Stato | Classi |
|---|---|
| Spento | `bg-ink/[.07] hover:bg-ink/10` |
| Attivo | `bg-brand text-white` |

Si usano in file che scorrono in orizzontale (`no-scrollbar`) o vanno a capo con `flex-wrap gap-1.5`. Per scegliere un'emoji ci sono cerchi `size-11 rounded-full`: quello scelto ha `bg-brand-soft ring-2 ring-brand`. **Dentro una fila che scorre l'anello va dentro** (`ring-inset`; nell'app `borderWidth: 2` invece di `boxShadow`): un anello esterno viene tagliato dai bordi della parte che scorre (dalla 2.21.0, barra delle reazioni). Un'azione accanto alla fila (come il «+» delle reazioni) resta ferma fuori dalla parte che scorre, dopo una lineetta `h-6 w-px bg-line`, con fondo `bg-ink/[.07]`; dove c'è altro da scorrere il bordo sfuma (`mask-image`). Nella pagina del post la barra non scorre ma va a capo (`wrap`), senza lineetta, e il «+» segue l'ultima reazione.

### 6.6 Barra di avanzamento

`h-2.5 overflow-hidden rounded-full bg-brand-soft`, con il riempimento `rounded-full`. Il colore del riempimento cambia con la soglia:

| Soglia | Colore |
|---|---|
| Sotto l'85% | `bg-brand` |
| Dall'85% | `bg-warn` |
| Dal 100% | `bg-bad` |

Accanto al colore servono sempre la parola e il numero: il colore da solo non basta. `role="meter"` con `aria-valuenow`.

### 6.7 «Si apre a richiesta» (Disclosure)

Una riga come le altre, con `ChevronDown` che ruota di 180° quando si apre. Il contenuto compare sotto, con `px-4 pb-4`. Serve per «Altre opzioni» e per i dettagli che non servono a tutti.

---

## 7. Navigazione e struttura delle pagine

### 7.1 Telefono: capsula in basso + cerchio «Aggiungi» (iOS 26)

```tsx
{/* velo che sfuma i contenuti sotto la barra */}
<div aria-hidden className="edge-bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 h-[calc(64px+var(--tabbar-bottom)+1rem)] lg:hidden" />
<nav className="fixed inset-x-0 bottom-(--tabbar-bottom) z-30 mx-auto flex max-w-xl items-center gap-2 px-3 lg:hidden">
  <ul className="glass-strong relative flex h-[64px] min-w-0 flex-1 items-center rounded-full px-1">
    {/* la goccia sotto la sezione attiva, che scivola */}
    <span aria-hidden className="absolute top-1 left-1 h-[56px] rounded-full bg-ink/[.08] shadow-[inset_0_1px_0_var(--glass-edge)]
      transition-transform duration-500 ease-spring"
      style={{ width: `calc((100% - 8px) / ${n})`, transform: `translateX(${attiva * 100}%)` }} />
    {/* ogni voce: flex h-[56px] flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold
        attiva = text-brand-ink + strokeWidth 2.4 · spenta = text-ink/75 + strokeWidth 1.9 · icona size-6 */}
  </ul>
  <a className="glass-tint grid size-[64px] shrink-0 place-items-center rounded-full transition-transform duration-300 ease-spring active:scale-90">
    <Plus className="size-7" strokeWidth={2.6} />
  </a>
</nav>
```

- **Massimo 3 o 4 sezioni**, ognuna con icona e nome.
- Il cerchio dell'azione più frequente sta staccato, a destra.
- In fondo alla pagina va uno spazio vuoto alto `calc(64px + var(--tabbar-bottom) + .5rem)`, così l'ultimo contenuto non finisce sotto la capsula.
- Le notifiche sono un pallino rosso `bg-bad text-white text-[11px] font-bold rounded-full min-w-5`, in alto a destra dell'icona. Oltre 9 scrive «9+».

### 7.2 Computer: pannello di vetro a sinistra

```tsx
<aside className="glass fixed inset-y-3 left-3 z-30 hidden w-60 flex-col overflow-y-auto rounded-3xl px-3 py-5 lg:flex">
  <Wordmark className="px-4 text-[1.875rem]" />
  <a className="glass-tint mt-6 flex h-12 items-center justify-center gap-2 rounded-full font-semibold">+ Aggiungi</a>
  {/* voci: flex h-12 items-center gap-3 rounded-full px-4 font-semibold
      attiva = bg-ink/[.07] text-brand-ink · spenta = hover:bg-ink/[.05] */}
  {/* gruppo secondario: titoletto mt-6 mb-1 px-4 text-sm font-semibold text-muted */}
  {/* in fondo: la tua scheda profilo (foto o iniziale + nome) */}
</aside>
```

Il contenuto si sposta a destra con `lg:pl-66`.

### 7.3 Barra in alto e titolo grande

- **Barra:**
  - `header.edge-top sticky top-0 z-20 pt-safe`;
  - dentro una griglia `grid-cols-[1fr_minmax(0,auto)_1fr] min-h-15 items-center gap-2 px-3`: pulsante a sinistra, titolo al centro, azioni a destra;
  - senza fondo: compare il velo solo quando la pagina scorre (`data-scrolled` quando `scrollY > 2`).
- **Pulsanti tondi di vetro:** `glass grid size-11 place-items-center rounded-full text-ink transition-transform duration-300 ease-spring active:scale-90`. Icone: `ChevronLeft size-6` per tornare indietro, `X size-5` per chiudere.
- **Pagine principali:**
  - titolo grande sotto la barra, a sinistra (`text-[2.125rem] font-extrabold`);
  - quando esce da sotto la barra (IntersectionObserver), al centro della barra compare il titolo piccolo, con una dissolvenza e uno spostamento di 4px;
  - a destra, sempre per ultimo, il **pulsante profilo**: la tua foto o l'iniziale in un cerchio `size-11`.
- **Sottopagine e fogli:** freccia indietro (o X) e titolo piccolo centrato, niente titolo grande.
- **Larghezza del contenuto:**

  | Tipo di pagina | Classi |
  |---|---|
  | Moduli e impostazioni | `max-w-2xl` |
  | Cruscotti | `max-w-6xl` |

  Margini laterali `px-4` sul telefono e `lg:px-6` sul computer.

### 7.4 Fogli dal basso (sheet)

I moduli di aggiunta e modifica salgono dal basso, come in iOS. La pagina di prima resta disegnata sotto, ferma e `inert`.

- **Pannello:**
  - `absolute inset-x-0 rounded-t-[2rem] bg-canvas overflow-hidden`;
  - in alto parte a `calc(safe-area-top + .625rem)`;
  - ombra `inset 0 1px 0 rgba(255,255,255,.55), 0 -10px 40px -12px rgba(0,0,0,.3)`.

  È **pieno**, non di vetro: di vetro sono i suoi pulsanti.
- **Maniglia:** `mx-auto block h-[5px] w-9 rounded-full bg-ink/20` in cima.
- **Fondo dietro:** `rgba(8,20,15,.28)`, oppure `rgba(0,0,0,.55)` nel tema scuro, con una dissolvenza di 0,35 s.
- **Si chiude con:**
  - la X;
  - il tasto Esc;
  - un tocco fuori dal foglio;
  - un trascinamento verso il basso, solo se il contenuto è già in cima: oltre una soglia, o veloce e oltre 40px.
- **Tastiera:** il foglio segue la parte visibile con `visualViewport`, che aggiorna `--vv-top` e `--vv-h`.
- **Sul computer:** un riquadro centrato `rounded-3xl`, largo `min(42rem, 100vw - 3rem)`, alto al massimo `100vh - 12vh`, con l'animazione `pop-in`.
- **Mentre carica:** il foglio sale solo quando il modulo è pronto (al massimo 0,6 s di attesa), altrimenti si vede salire un caricamento vuoto.

```css
.sheet-panel { animation: sheet-in .5s var(--ease-soft); }
.sheet[data-closing] .sheet-panel { animation: sheet-out .36s cubic-bezier(.4,0,1,1) forwards; }
.sheet[data-closing] .sheet-backdrop { animation: fade-out .35s var(--ease-soft) forwards; }
```

### 7.5 «Annulla» (toast)

```tsx
<div role="status" className="glass-strong fixed inset-x-4 bottom-[calc(64px+var(--tabbar-bottom)+.75rem)] z-40 mx-auto
  flex max-w-md animate-[pop-in_.45s_var(--ease-spring)] items-center gap-3 rounded-full py-1.5 pr-1.5 pl-5 text-base">
  <span className="min-w-0 flex-1">Nota eliminata</span>
  <button className="min-h-11 shrink-0 rounded-full px-4 font-bold text-brand-ink active:bg-ink/[.07]">Annulla</button>
</div>
```

Resta qualche secondo e sparisce cambiando pagina.

### 7.6 Pagina profilo e impostazioni

1. In cima, **la tua scheda**: foto, nome e «Modifica profilo».
2. Poi sezioni con un titolo fuori dal riquadro (5.2) ed elenchi di righe (5.3), dalle più usate alle più rare. Per esempio: Account e dispositivi → i dati dell'app → App (Aspetto, notifiche…) → Privacy e sicurezza.
3. **Aspetto** è una pagina sola: grandezza del testo (segmenti), tema chiaro/scuro/automatico (segmenti), «Effetto vetro» (interruttore). Tema e vetro sono scelte del dispositivo.

---

## 8. Spazi, angoli, ombre

| Cosa | Valore |
|---|---|
| Margine laterale della pagina | `px-4` (16px) sul telefono, `px-6` sul computer |
| Padding dei riquadri | `p-4`; riquadro scuro `p-5 pt-6` |
| Spazio tra le sezioni | `mb-6` |
| Spazio tra titolo di sezione e riquadro | `mb-2` |
| Spazio tra campi di un modulo | `space-y-4` |
| Angoli | campi e avvisi `rounded-xl` (16px), riquadri `rounded-2xl` (24px), riquadro scuro, fogli e barra laterale `rounded-3xl` (32px), pulsanti e chip `rounded-full` |
| Angoli concentrici | dentro un riquadro, l'angolo interno = angolo esterno − margine (es. riquadro 24px con `p-1` → interno 20px) |
| Ombre | **solo** sul vetro e sull'azione principale. I riquadri non hanno ombra |
| Tocchi | minimo 44 × 44px (`size-11`, `min-h-11`); righe 56px; pulsanti grandi 52px (`min-h-13`) |

---

## 9. Movimento

```css
@keyframes sheet-in  { from { transform: translateY(100%); } }
@keyframes sheet-out { to   { transform: translateY(105%); } }
@keyframes pop-in    { from { opacity: 0; transform: translateY(.75rem) scale(.96); } }
@keyframes rise-in   { from { opacity: 0; transform: translateY(.5rem); } }
@keyframes fade-in   { from { opacity: 0; } }
@keyframes fade-out  { to   { opacity: 0; } }
@keyframes fill-in   { from { transform: scaleX(0); } }   /* la barra eroe si riempie come un liquido */

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: .01ms !important; animation-iteration-count: 1 !important;
    transition-duration: .01ms !important; scroll-behavior: auto !important;
  }
}
```

| Cosa | Movimento |
|---|---|
| Pressione di pulsanti e cerchi | `active:scale-[.97]` (pulsanti larghi) o `active:scale-90` (tondi), `duration-300 ease-spring` |
| Goccia della capsula, pillola dei segmenti | `duration-500 ease-spring` |
| Fogli | salgono in 0,5 s `ease-soft`, scendono in 0,36 s accelerando |
| Avvisi e «Annulla» | `pop-in .45s ease-spring` |
| Velo della barra, titolo piccolo | `.25–.3s ease-soft` |
| **Firma dell'app** | la barra nel riquadro scuro si riempie all'apertura: `fill-in 1s ease-spring`, `origin-left` |
| Prima volta su un elenco trascinabile | la prima riga si sposta da sola per un attimo, così si scopre il gesto |

Niente animazioni decorative continue (pulsazioni, brillii). Il movimento serve a far capire da dove arriva e dove va una cosa.

---

## 10. Colori con un significato (facoltativo)

Se l'app ha delle categorie che tornano ovunque, dai a ognuna **un colore fisso, con tre toni**:

| Tono | Uso | Esempio di classe |
|---|---|---|
| `mark` | barre, pallini, grafici | `bg-out` |
| `-ink` | testo | `text-out-ink` |
| `-soft` | fondi e piastrine | `bg-out-soft` |

Per esempio, in un'app che tiene i conti:

| Significato | Colore | `mark` | `-ink` | `-soft` |
|---|---|---|---|---|
| Entrate | azzurro | `#2a78d6` | `#1c5aa8` | `#e7f0fb` |
| Uscite | arancione | `#eb6834` | `#b3401e` | `#fcece6` |
| Da parte | verde acqua | `#1baf7a` | `#0a6b4c` | `#dcf4e9` |
| Amici | viola | `#6250d6` | `#4f3db8` | `#efebfb` |

**Evita la coppia verde/rosso per due cose opposte:** non passa il controllo per il daltonismo. Azzurro e arancione sì. Per le persone (avatar) bastano 6 colori a rotazione, assegnati sempre nello stesso ordine e sempre insieme all'iniziale e al nome. Nei grafici: griglia, assi ed etichette hanno i loro token, che cambiano con il tema, e il testo non prende mai il colore della serie.

---

## 11. iPhone e PWA

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#eef0ef" />                     <!-- = --wall-base; lo cambia lo script del tema -->
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="default" /> <!-- non black-translucent: farebbe le scritte sempre bianche -->
<meta name="apple-mobile-web-app-title" content="AuraNote" />
<link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png" />
```

- **Zone sicure:** `@utility pt-safe { padding-top: env(safe-area-inset-top); }` e `pb-safe` nello stesso modo.
- **Tema scuro:** lo script che lo cambia aggiorna anche `theme-color`, con il valore di `--wall-base` di quel tema.
- **Tira giù per aggiornare** nelle sezioni principali.
- `overscroll-behavior: contain` dentro i fogli.

---

## 12. Testi e tono

- **Parole semplici, frasi brevi, seconda persona** («Hai scritto», «Ti mancano»).
- Niente tecnicismi in vista. Se una parola serve davvero, si tocca e si spiega.
- Pulsanti con verbi: «Salva», «Aggiungi», «Rimetti», non «OK».
- Gli errori dicono **cosa è successo e cosa fare**, senza codici.
- Gli stati vuoti dicono come cominciare, con un esempio («Tocca + e scrivi la tua prima nota»).

---

## 13. Lista di controllo prima di pubblicare

- [ ] Il colore primario passa 4,5:1 con il bianco, e `brand-ink` passa 4,5:1 sul bianco.
- [ ] Nessun colore fisso nei componenti; il tema scuro funziona senza ritocchi.
- [ ] Il vetro sta solo su barre, pulsanti tondi, capsula, avvisi; i riquadri sono pieni.
- [ ] Un solo `hero-surface` e una sola azione `glass-tint` per schermata (più il «+» della capsula).
- [ ] Testo 16px normale, mai sotto 14px, tutto in `rem`; la «Grandezza del testo» al 125% non rompe niente.
- [ ] Tocchi ≥ 44px; campi ≥ 16px.
- [ ] «Riduci trasparenza», «Aumenta contrasto», «Riduci movimento» e l'interruttore del vetro funzionano. Su Android il vetro parte spento.
- [ ] Focus visibile da tastiera su tutto (`:focus-visible` con il colore primario).
- [ ] Le cifre sono `tabular-nums`.
- [ ] Le azioni rapide hanno «Annulla», non una conferma.
- [ ] Da app installata su iPhone non c'è uno stacco sotto la striscia dell'ora.
