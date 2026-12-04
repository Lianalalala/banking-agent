export const twd = (minor: number) => new Intl.NumberFormat("zh-TW", { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(minor / 100);
export const yen = (amount: number) => new Intl.NumberFormat("zh-TW").format(amount);
// 0.20710 → "0.2071", 0.02711 → "0.02711", 33.30500 → "33.305": the way the board prints each currency.
export const rate = (e5: number) => e5 < 100_000 ? (e5 / 100_000).toFixed(5).replace(/0$/, "") : String(e5 / 100_000);
export const asOfLabel = (asOf: string) => asOf.length > 10 ? localTime(asOf) : asOf;
export const localTime = (at: string) => new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
}).format(new Date(at));
export const today = () => new Date().toISOString().slice(0, 10);
export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
