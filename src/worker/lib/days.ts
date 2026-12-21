/** Il giorno (ora italiana) di un istante, come 'AAAA-MM-GG' (dalla 2.33.0: user_days, attivi e ritorno). */
const dayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" });

export const romeDay = (ms: number): string => dayFormatter.format(new Date(ms));
