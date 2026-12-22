/**
 * Email dell'account (dalla 2.35.0): conferma dell'indirizzo e link per reimpostare la password, spedite con Resend
 * (il piano gratis di Cloudflare scrive solo a indirizzi verificati da noi).
 *
 * Segreto del Worker: RESEND_API_KEY. Finché manca le email sono spente e le API lo dicono, il resto funziona.
 * In locale (127.0.0.1) senza chiave il link finisce nel log del server, così si può provare tutto.
 */
type MailEnv = Env & { RESEND_API_KEY?: string };

const FROM = "AuraTracker <noreply@auratracker.it>";
const REPLY_TO = "support@auratracker.it";

const isLocal = (origin: string) => ["127.0.0.1", "localhost"].includes(new URL(origin).hostname);

export const emailAvailable = (env: Env, origin: string) => !!(env as MailEnv).RESEND_API_KEY || isLocal(origin);

interface Mail {
  to: string;
  subject: string;
  /** Titolo grande nella testata, con la sua emoji sopra. */
  emoji: string;
  title: string;
  /** Solo testo nostro e username (lettere, numeri, «.» e «_»): niente da scappare. */
  username: string;
  intro: string;
  button: string;
  link: string;
  /** Quanto vale il link, nel riquadro. */
  expiry: string;
  /** Cosa fare se non l'hai chiesto tu. */
  ignore: string;
}

const FONT = "font-family:ui-rounded,'SF Pro Rounded',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/**
 * Il modello delle email, con lo stile dell'app: testata scura col viola del marchio, scheda bianca, pulsante a pillola.
 * Tabelle e stili in linea perché i programmi di posta (Outlook, Gmail) ignorano quasi tutto il resto; ogni sfumatura
 * ha sotto il suo colore pieno. L'icona viene sempre dal sito vero: da un indirizzo locale non si vedrebbe.
 */
function mailHtml(m: Mail) {
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${m.subject}</title>
<style>
@media (prefers-color-scheme: dark) {
  .page { background: #0f0c1a !important }
  .card { background: #1d1830 !important }
  .ink { color: #f4f2fb !important }
  .muted { color: #aaa3c2 !important }
  .box { background: #2a2342 !important }
  .link { color: #b9a3ff !important }
}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:#ece9f8">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${m.intro} ${m.expiry}</div>
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" style="background:#ece9f8"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
<tr><td align="center" bgcolor="#1d1830" style="padding:34px 24px 38px;border-radius:28px 28px 0 0;background-color:#1d1830;background-image:radial-gradient(circle at 85% 0%,#8a4a86 0%,rgba(138,74,134,0) 55%),radial-gradient(circle at 10% 10%,#6b4fd8 0%,rgba(107,79,216,0) 65%)">
<img src="https://auratracker.it/icons/icon-192.png" width="64" height="64" alt="" style="display:block;margin:0 auto;border:0;border-radius:18px">
<p style="${FONT};margin:12px 0 26px;font-size:22px;line-height:1;font-weight:900;letter-spacing:-1px;color:#ffffff">auratracker<span style="color:#b9a3ff">.</span></p>
<p style="margin:0 0 10px;font-size:44px;line-height:1">${m.emoji}</p>
<h1 style="${FONT};margin:0;font-size:28px;line-height:1.15;font-weight:800;letter-spacing:-.5px;color:#ffffff">${m.title}</h1>
</td></tr>
<tr><td class="card" align="center" bgcolor="#ffffff" style="padding:30px 26px 28px;border-radius:0 0 28px 28px;background:#ffffff">
<p class="ink" style="${FONT};margin:0 0 6px;font-size:18px;line-height:1.4;font-weight:700;color:#1d1830">Ciao @${m.username}!</p>
<p class="ink" style="${FONT};margin:0 0 26px;font-size:16px;line-height:1.5;color:#1d1830">${m.intro}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#6b4fd8" style="border-radius:999px;background-color:#6b4fd8;background-image:linear-gradient(180deg,#8068e0,#5b3fc4)">
<a href="${m.link}" style="${FONT};display:inline-block;padding:16px 34px;font-size:17px;line-height:1.2;font-weight:800;color:#ffffff;text-decoration:none;border-radius:999px">${m.button}</a>
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px"><tr><td class="box" bgcolor="#f4f2fb" style="padding:14px 16px;border-radius:16px;background:#f4f2fb">
<p class="ink" style="${FONT};margin:0 0 4px;font-size:14px;line-height:1.5;font-weight:700;color:#1d1830">⏳ ${m.expiry}</p>
<p class="muted" style="${FONT};margin:0;font-size:14px;line-height:1.5;color:#6a6480">${m.ignore}</p>
</td></tr></table>
<p class="muted" style="${FONT};margin:22px 0 0;font-size:12px;line-height:1.5;color:#6a6480">Il pulsante non va? Copia questo link nel browser:<br><a class="link" href="${m.link}" style="color:#6b4fd8;word-break:break-all">${m.link}</a></p>
</td></tr>
<tr><td align="center" style="padding:20px 16px 0">
<p class="muted" style="${FONT};margin:0;font-size:13px;line-height:1.6;color:#6a6480">Il gioco dell'aura tra amici ✨<br>Serve aiuto? <a class="link" href="mailto:${REPLY_TO}" style="color:#6b4fd8;font-weight:700;text-decoration:none">${REPLY_TO}</a></p>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}

/** La stessa email in solo testo, per chi non vede l'HTML (e per i filtri antispam). */
const mailText = (m: Mail) => `${m.title}\n\nCiao @${m.username}! ${m.intro}\n\n${m.button}: ${m.link}\n\n${m.expiry} ${m.ignore}\n\nServe aiuto? ${REPLY_TO}`;

/** Spedisce; lancia se Resend rifiuta (senza l'indirizzo nel messaggio: gli errori finiscono nei registri). */
async function sendMail(env: Env, origin: string, m: Mail) {
  const key = (env as MailEnv).RESEND_API_KEY?.trim();
  if (!key) {
    if (!isLocal(origin)) throw new Error("Email spente: manca RESEND_API_KEY");
    console.log(`[email di prova] ${m.subject}: ${m.link}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [m.to], reply_to: REPLY_TO, subject: m.subject, html: mailHtml(m), text: mailText(m) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend ha risposto ${res.status}`);
  await res.body?.cancel();
}

// Il token sta dopo «#»: il browser non lo manda ai server, quindi non finisce nei registri.
export const sendVerifyEmail = (env: Env, origin: string, to: string, username: string, token: string) =>
  sendMail(env, origin, {
    to,
    username,
    subject: "Conferma la tua email ✉️",
    emoji: "✉️",
    title: "Conferma la tua email",
    intro: "Un tocco e questo indirizzo è collegato al tuo account: ti servirà per rientrare se dimentichi la password.",
    button: "Conferma l'email",
    link: `${origin}/conferma-email#${token}`,
    expiry: "Il link vale 24 ore.",
    ignore: "Non hai chiesto tu di aggiungerlo? Ignora questa email, non succede nulla.",
  });

export const sendResetEmail = (env: Env, origin: string, to: string, username: string, token: string) =>
  sendMail(env, origin, {
    to,
    username,
    subject: "Scegli una nuova password 🔑",
    emoji: "🔑",
    title: "Password dimenticata?",
    intro: "Capita anche a chi ha tantissima aura. Scegline una nuova e torna a giocare con i tuoi amici.",
    button: "Scegli la nuova password",
    link: `${origin}/reimposta-password#${token}`,
    expiry: "Il link vale un'ora e una volta sola.",
    ignore: "Non l'hai chiesto tu? Ignora questa email: la password resta quella di prima.",
  });
