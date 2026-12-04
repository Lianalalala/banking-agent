export const twd = (minor: number) => new Intl.NumberFormat("zh-TW", { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(minor / 100);
export const yen = (amount: number) => new Intl.NumberFormat("zh-TW").format(amount);
export const rate = (milli: number) => (milli / 1000).toFixed(3);
export const localTime = (at: string) => new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
}).format(new Date(at));
