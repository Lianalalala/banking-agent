export function twd(minor: number): string {
  return new Intl.NumberFormat("zh-TW", {
    minimumFractionDigits: minor % 100 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}

export function yen(amount: number): string {
  return new Intl.NumberFormat("zh-TW").format(amount);
}

export function localTime(at: string): string {
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(at));
}
