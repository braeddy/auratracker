/**
 * Reazioni con un'emoji a scelta (dalla 2.21.0): oltre alle cinque fisse (`REACTIONS`) si può reagire con
 * qualunque emoji, scelta dal pannello delle emoji (webapp e app), che non apre mai la tastiera normale.
 * TypeScript puro: lo usano worker, webapp e app.
 */
/** Le cinque reazioni sempre a portata di dito (riesportate da schemas.ts). */
export const REACTIONS = ["🔥", "💀", "😂", "👑", "🤡"] as const;
export type Reaction = (typeof REACTIONS)[number];

/** Quante reazioni diverse può mettere una persona sullo stesso post. */
export const REACTIONS_PER_USER_MAX = 8;

// Un'emoji sola: bandiere (due lettere regionali), tasti (1️⃣), oppure un pittogramma con variante, tono della
// pelle e sequenze unite da ZWJ (👨‍👩‍👧, 🏳️‍🌈). Costruita a richiesta: un motore senza `\p{}` non va in errore all'avvio.
let emojiRe: RegExp | null | undefined;
function emojiRegex(): RegExp | null {
  if (emojiRe !== undefined) return emojiRe;
  try {
    const pic = "[\\p{Extended_Pictographic}\\p{Emoji_Presentation}](?:\\uFE0F|\\p{Emoji_Modifier})?";
    emojiRe = new RegExp(
      `^(?:\\p{Regional_Indicator}{2}|[0-9#*]\\uFE0F?\\u20E3|${pic}(?:\\u200D${pic})*|\\u{1F3F4}[\\u{E0061}-\\u{E007A}]+\\u{E007F})$`,
      "u",
    );
  } catch {
    emojiRe = null;
  }
  return emojiRe;
}

/** È una sola emoji (al massimo 32 caratteri UTF-16)? */
export function isSingleEmoji(s: string): boolean {
  if (s.length === 0 || s.length > 32) return false;
  const re = emojiRegex();
  // senza espressioni Unicode (motori vecchi) si fida: il server controlla comunque
  return re ? re.test(s) : true;
}

/** Ordine delle reazioni di un post: prima le cinque fisse, poi le altre dalla più usata. */
export function sortReactions<T extends { emoji: string; count: number }>(list: T[]): T[] {
  const fixed = (e: string) => {
    const i = (REACTIONS as readonly string[]).indexOf(e);
    return i === -1 ? REACTIONS.length : i;
  };
  return [...list].sort((a, b) => fixed(a.emoji) - fixed(b.emoji) || b.count - a.count || (a.emoji < b.emoji ? -1 : a.emoji > b.emoji ? 1 : 0));
}

const list = (s: string) => s.split(" ").filter(Boolean);

/** Le emoji del pannello, per gruppi come sulla tastiera delle emoji. */
export const EMOJI_GROUPS: Array<{ id: string; label: string; icon: string; emojis: string[] }> = [
  {
    id: "faccine",
    label: "Faccine",
    icon: "😀",
    emojis: list(
      "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 🫠 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😙 🥲 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🫢 🫣 🤫 🤔 🫡 🤐 🤨 😐 😑 😶 🫥 😏 😒 🙄 😬 😮‍💨 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 😵‍💫 🤯 🤠 🥳 🥸 😎 🤓 🧐 😕 🫤 😟 🙁 😮 😯 😲 😳 🥺 🥹 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 ☠️ 💩 🤡 👹 👺 👻 👽 👾 🤖 😺 😸 😹 😻 😼 😽 🙀 😿 😾 🙈 🙉 🙊",
    ),
  },
  {
    id: "gesti",
    label: "Persone e gesti",
    icon: "👍",
    emojis: list(
      "👋 🤚 🖐️ ✋ 🖖 🫱 🫲 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 🖕 👇 ☝️ 🫵 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 🦾 🧠 🫀 👀 👁️ 👅 👄 🫦 👶 🧒 👦 👧 🧑 👱 👨 🧔 👩 🧓 👴 👵 🙍 🙎 🙅 🙆 💁 🙋 🧏 🙇 🤦 🤷 👮 🕵️ 💂 🥷 👷 🫅 🤴 👸 👳 🧕 🤵 👰 🤰 🫄 👼 🎅 🤶 🦸 🦹 🧙 🧚 🧛 🧜 🧝 🧞 🧟 💆 💇 🚶 🧍 🧎 🏃 💃 🕺 🕴️ 👯 🧖 🧗 🤺 🏇 ⛷️ 🏂 🏌️ 🏄 🚣 🏊 ⛹️ 🏋️ 🚴 🤸 🤼 🤽 🤾 🤹 🧘 🛀 👭 👫 👬 💏 💑 👪 🗣️ 👤 👥",
    ),
  },
  {
    id: "cuori",
    label: "Cuori e simboli",
    icon: "❤️",
    emojis: list(
      "❤️ 🩷 🧡 💛 💚 💙 🩵 💜 🤎 🖤 🩶 🤍 💔 ❤️‍🔥 ❤️‍🩹 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 💋 💯 💢 💥 💫 💦 💨 🕳️ 💬 👁️‍🗨️ 🗨️ 🗯️ 💭 💤 🔥 ✨ 🌟 ⭐ ⚡ 🌈 ☀️ 🎯 🏆 🥇 🥈 🥉 🏅 🎖️ 👑 💎 🔔 🎵 🎶 ✅ ❌ ❎ ⭕ 🛑 ⛔ 🚫 ❗ ❕ ❓ ❔ ‼️ ⁉️ ⚠️ 🚸 🔞 ♻️ 🆒 🆕 🆗 🆙 🆘 🔝 🔙 🔜 ➕ ➖ ✖️ ➗ 🟰 ♾️ 💲 ™️ ©️ ®️ 〰️ ➰ 🔴 🟠 🟡 🟢 🔵 🟣 🟤 ⚫ ⚪ 🟥 🟧 🟨 🟩 🟦 🟪 🟫 ⬛ ⬜ 🔺 🔻 🔸 🔹 🔶 🔷 💠 🔘 🏁 🚩 🏳️ 🏴 🏳️‍🌈 🏴‍☠️ 🇮🇹",
    ),
  },
  {
    id: "animali",
    label: "Animali e natura",
    icon: "🐶",
    emojis: list(
      "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐻‍❄️ 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🪱 🐛 🦋 🐌 🐞 🐜 🪰 🪲 🦟 🦗 🕷️ 🦂 🐢 🐍 🦎 🦖 🦕 🐙 🦑 🦐 🦞 🦀 🐡 🐠 🐟 🐬 🐳 🐋 🦈 🦭 🐊 🐅 🐆 🦓 🦍 🦧 🐘 🦛 🦏 🐪 🐫 🦒 🦘 🦬 🐃 🐂 🐄 🐎 🐖 🐏 🐑 🦙 🐐 🦌 🐕 🐩 🦮 🐈 🐈‍⬛ 🪶 🐓 🦃 🦤 🦚 🦜 🦢 🦩 🕊️ 🐇 🦝 🦨 🦡 🦫 🦦 🦥 🐁 🐀 🐿️ 🦔 🌵 🎄 🌲 🌳 🌴 🪵 🌱 🌿 ☘️ 🍀 🎍 🪴 🎋 🍃 🍂 🍁 🍄 🐚 🪨 🌾 💐 🌷 🌹 🥀 🪷 🌺 🌸 🌼 🌻 🌞 🌝 🌛 🌜 🌚 🌕 🌙 🌎 🪐 💫 ⭐ 🌟 ✨ ⚡ ☄️ 💥 🔥 🌪️ 🌈 ☀️ 🌤️ ⛅ 🌥️ ☁️ 🌦️ 🌧️ ⛈️ 🌩️ 🌨️ ❄️ ☃️ ⛄ 🌬️ 💨 💧 💦 🫧 ☔ 🌊",
    ),
  },
  {
    id: "cibo",
    label: "Cibo e bevande",
    icon: "🍕",
    emojis: list(
      "🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🍆 🥑 🥦 🥬 🥒 🌶️ 🫑 🌽 🥕 🫒 🧄 🧅 🥔 🍠 🥐 🥯 🍞 🥖 🥨 🧀 🥚 🍳 🧈 🥞 🧇 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🫓 🥪 🥙 🧆 🌮 🌯 🫔 🥗 🥘 🫕 🥫 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🦪 🍤 🍙 🍚 🍘 🍥 🥠 🥮 🍢 🍡 🍧 🍨 🍦 🥧 🧁 🍰 🎂 🍮 🍭 🍬 🍫 🍿 🍩 🍪 🌰 🥜 🍯 🥛 🍼 🫖 ☕ 🍵 🧃 🥤 🧋 🍶 🍺 🍻 🥂 🍷 🥃 🍸 🍹 🧉 🍾 🧊 🥄 🍴 🍽️",
    ),
  },
  {
    id: "attivita",
    label: "Attività e oggetti",
    icon: "⚽",
    emojis: list(
      "⚽ 🏀 🏈 ⚾ 🥎 🎾 🏐 🏉 🥏 🎱 🪀 🏓 🏸 🏒 🏑 🥍 🏏 🪃 🥅 ⛳ 🪁 🏹 🎣 🤿 🥊 🥋 🎽 🛹 🛼 🛷 ⛸️ 🥌 🎿 🎪 🎭 🎨 🎬 🎤 🎧 🎼 🎹 🥁 🪘 🎷 🎺 🪗 🎸 🪕 🎻 🎲 ♟️ 🎮 🕹️ 🎰 🧩 🎉 🎊 🎈 🎁 🎀 🪄 🎃 🎆 🎇 🧨 📱 💻 ⌨️ 🖥️ 🖨️ 🖱️ 💾 💿 📷 📸 📹 🎥 📺 📻 ⏰ ⌛ ⏳ 📡 🔋 🪫 🔌 💡 🔦 🕯️ 🧯 💸 💵 💶 💰 💳 🪙 ⚖️ 🧰 🔧 🔨 ⚒️ 🛠️ ⛏️ 🪚 🔩 ⚙️ 🧱 ⛓️ 🧲 🔫 💣 🪓 🔪 🗡️ ⚔️ 🛡️ 🚬 ⚰️ 🪦 🔮 📿 🧿 🪬 💈 ⚗️ 🔭 🔬 🩹 🩺 💊 💉 🩸 🧬 🦠 🧫 🧪 🌡️ 🧹 🧺 🧻 🚽 🚿 🛁 🧼 🪥 🧽 🛎️ 🔑 🗝️ 🚪 🪑 🛋️ 🛏️ 🧸 🪆 🖼️ 🪞 🪟 🛍️ 🛒 🎟️ 🎫 ✉️ 📩 📦 📮 📝 📚 📖 🔖 📎 ✂️ 📌 📍 🖊️ ✏️ 🔍 🔒 🔓",
    ),
  },
  {
    id: "viaggi",
    label: "Viaggi e luoghi",
    icon: "🚗",
    emojis: list(
      "🚗 🚕 🚙 🚌 🚎 🏎️ 🚓 🚑 🚒 🚐 🛻 🚚 🚛 🚜 🛵 🏍️ 🛺 🚲 🛴 🚨 🚔 🚍 🚘 🚖 🚡 🚠 🚟 🚃 🚋 🚞 🚝 🚄 🚅 🚈 🚂 🚆 🚇 🚊 🚉 ✈️ 🛫 🛬 🛩️ 💺 🛰️ 🚀 🛸 🚁 🛶 ⛵ 🚤 🛥️ 🛳️ ⛴️ 🚢 ⚓ 🪝 ⛽ 🚧 🚦 🚥 🚏 🗺️ 🗿 🗽 🗼 🏰 🏯 🏟️ 🎡 🎢 🎠 ⛲ ⛱️ 🏖️ 🏝️ 🏜️ 🌋 ⛰️ 🏔️ 🗻 🏕️ ⛺ 🛖 🏠 🏡 🏘️ 🏚️ 🏗️ 🏭 🏢 🏬 🏣 🏤 🏥 🏦 🏨 🏪 🏫 🏩 💒 🏛️ ⛪ 🕌 🕍 🛕 🕋 ⛩️ 🛤️ 🛣️ 🗾 🎑 🏞️ 🌅 🌄 🌠 🎇 🎆 🌇 🌆 🏙️ 🌃 🌌 🌉 🌁",
    ),
  },
];
