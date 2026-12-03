/**
 * Frasi sotto l'aura nel riquadro scuro del profilo (dalla 1.7.4). Sette fasce in base all'aura;
 * ogni volta che si apre il profilo ne esce una a caso della fascia giusta. Scritte senza «tu»
 * né «lui/lei», così vanno bene sul tuo profilo e su quello degli altri.
 */
const TIERS: Array<{ min: bigint; phrases: string[] }> = [
  {
    min: 10_000n,
    phrases: [
      "Aura da leggenda. Si parla di questa persona nei corridoi.",
      "Livello di aura: statua in piazza.",
      "Più aura di così c'è solo il sole.",
      "Qui l'aura si misura in tonnellate.",
      "Anche le foto sfocate vengono bene, con quest'aura.",
      "Aura certificata, imbattuta, irraggiungibile.",
      "Quando entra in una stanza, la stanza migliora.",
      "Il marchio di fabbrica dell'aura.",
    ],
  },
  {
    min: 1_000n,
    phrases: [
      "Aura in gran forma.",
      "L'aura sta salendo e si sente.",
      "Una presenza che non passa inosservata.",
      "Ha capito come si fa.",
      "Gli amici prendono appunti.",
      "Aura solida, di quella buona.",
      "Sulla strada giusta per diventare leggenda.",
      "Vibrazioni decisamente positive.",
    ],
  },
  {
    min: 1n,
    phrases: [
      "L'aura sta germogliando.",
      "Piccoli passi, ma nella direzione giusta.",
      "Un buon inizio, l'aura c'è.",
      "Aura in rodaggio.",
      "Qualcosa di bello sta succedendo.",
      "Positivi, con calma.",
      "La scintilla c'è, ora serve il fuoco.",
      "Aura leggera ma sincera.",
    ],
  },
  {
    min: 0n,
    phrases: [
      "Aura perfettamente in equilibrio.",
      "Zero assoluto: tutto deve ancora succedere.",
      "Pagina bianca, tutto da scrivere.",
      "Né santi né peccatori.",
      "Svizzera dell'aura: neutralità totale.",
      "Il calcolo torna: zero spaccato.",
    ],
  },
  {
    min: -999n,
    phrases: [
      "Un piccolo inciampo, niente di grave.",
      "L'aura ha preso un raffreddore.",
      "Giornata storta, capita a tutti.",
      "Leggermente in rosso, ma recuperabile.",
      "Un passo indietro per prendere la rincorsa.",
      "L'aura è andata a fare un giro.",
      "Qualche nuvola, ma passa.",
      "Serve un post riparatore.",
    ],
  },
  {
    min: -9_999n,
    phrases: [
      "L'aura è in caduta libera.",
      "Momento no, decisamente no.",
      "Gli amici osservano preoccupati.",
      "L'aura chiede aiuto.",
      "Servirà una grande impresa per risalire.",
      "Bollino rosso sull'aura.",
      "Tempesta in corso, allacciare le cinture.",
      "Questa aura ha visto giorni migliori.",
    ],
  },
  {
    min: -(10n ** 40n),
    phrases: [
      "Aura dispersa, si cercano volontari.",
      "Abisso totale: da qui si può solo risalire.",
      "L'aura è finita sottoterra.",
      "Leggendario, ma al contrario.",
      "Record negativo in vista.",
      "Neanche un miracolo, forse due.",
      "Aura in modalità cattivo dei film.",
      "Il fondo è stato toccato, e anche scavato.",
    ],
  },
];

/** Le frasi della fascia di questa aura (stringa decimale esatta, come arriva dall'API). */
export function auraPhrases(aura: string): string[] {
  let value: bigint;
  try {
    value = BigInt(aura);
  } catch {
    value = 0n;
  }
  return (TIERS.find((t) => value >= t.min) ?? TIERS[TIERS.length - 1]!).phrases;
}

/** Una frase a caso della fascia giusta. */
export function randomAuraPhrase(aura: string, random: () => number = Math.random): string {
  const list = auraPhrases(aura);
  return list[Math.floor(random() * list.length)] ?? list[0]!;
}
