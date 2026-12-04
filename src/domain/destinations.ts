import { yen } from "./format.ts";
import { DAILY_CASH_JPY } from "./sources.ts";

// Foreign amounts are whole units of the currency. quick: typical price tags for the spending calculator.
// atm: the bank's foreign-currency ATMs hand out these notes; the others are bought at a counter.
export const CURRENCIES = {
  JPY: { name: "日圓", symbol: "¥", quick: [1_200, 4_800, 12_800], atm: true },
  KRW: { name: "韓元", symbol: "₩", quick: [5_000, 20_000, 60_000], atm: false },
  THB: { name: "泰銖", symbol: "฿", quick: [100, 500, 1_500], atm: false },
  VND: { name: "越南盾", symbol: "₫", quick: [50_000, 200_000, 600_000], atm: false },
  SGD: { name: "新加坡幣", symbol: "S$", quick: [5, 20, 60], atm: false },
  MYR: { name: "馬來幣", symbol: "RM", quick: [15, 60, 180], atm: false },
  PHP: { name: "菲律賓披索", symbol: "₱", quick: [200, 800, 2_500], atm: false },
  IDR: { name: "印尼盾", symbol: "Rp", quick: [50_000, 200_000, 600_000], atm: false },
  USD: { name: "美元", symbol: "US$", quick: [5, 20, 60], atm: true },
} as const;
export type Currency = keyof typeof CURRENCIES;

// Japan, Korea and the eleven countries of Southeast Asia. currency is what a traveller from Taiwan prepares before
// leaving, which is not always the local one (see note). dailyCash is a per-person estimate where a published
// statistic supports one; elsewhere the traveller sets it.
export const DESTINATIONS = {
  JP: { name: "日本", city: "東京", currency: "JPY", dailyCash: DAILY_CASH_JPY, note: null },
  KR: { name: "韓國", city: "首爾", currency: "KRW", dailyCash: null, note: null },
  TH: { name: "泰國", city: "曼谷", currency: "THB", dailyCash: null, note: null },
  VN: { name: "越南", city: "峴港", currency: "VND", dailyCash: null, note: null },
  SG: { name: "新加坡", city: "新加坡", currency: "SGD", dailyCash: null, note: null },
  MY: { name: "馬來西亞", city: "吉隆坡", currency: "MYR", dailyCash: null, note: null },
  PH: { name: "菲律賓", city: "宿霧", currency: "PHP", dailyCash: null, note: null },
  ID: { name: "印尼", city: "峇里島", currency: "IDR", dailyCash: null, note: null },
  KH: { name: "柬埔寨", city: "暹粒", currency: "USD", dailyCash: null, note: "柬埔寨普遍通用美元，所以準備美元。" },
  LA: { name: "寮國", city: "龍坡邦", currency: "USD", dailyCash: null, note: "台灣買不到寮國基普，帶美元到當地再換。" },
  MM: { name: "緬甸", city: "仰光", currency: "USD", dailyCash: null, note: "台灣買不到緬元，帶美元到當地再換。" },
  BN: { name: "汶萊", city: "斯里巴加灣", currency: "SGD", dailyCash: null, note: "新加坡幣在汶萊與汶萊幣等值通用，所以準備新加坡幣。" },
  TL: { name: "東帝汶", city: "帝力", currency: "USD", dailyCash: null, note: "東帝汶的官方貨幣就是美元。" },
} as const satisfies Record<string, { name: string; city: string; currency: Currency; dailyCash: number | null; note: string | null }>;
export type Country = keyof typeof DESTINATIONS;
export const COUNTRIES = Object.keys(DESTINATIONS) as [Country, ...Country[]];

// Bank selling rates, TWD per unit × 100,000. online: the board quotes a spot rate, so the currency can be bought
// online into an FX account; without one only notes are sold and spotSellE5 repeats the cash rate.
export interface RatePair { spotSellE5: number; cashSellE5: number; online: boolean }
export interface Board { rates: Partial<Record<Currency, RatePair>>; source: "bot" | "taifex" | "snapshot"; asOf: string }
export interface Market extends RatePair { currency: Currency; source: Board["source"]; asOf: string }

const pair = (cashSellE5: number, spotSellE5?: number): RatePair => ({ cashSellE5, spotSellE5: spotSellE5 ?? cashSellE5, online: spotSellE5 !== undefined });
// Bank of Taiwan board at 2026-12-04 15:18, used for any currency the live sources cannot supply.
export const SNAPSHOT = { source: "snapshot", asOf: "2026-12-04", rates: {
  JPY: pair(20_890, 20_740), USD: pair(3_330_500, 3_308_500), SGD: pair(2_581_000, 2_557_000), THB: pair(103_160, 99_500),
  KRW: pair(2_711), VND: pair(145), MYR: pair(837_800), PHP: pair(58_120), IDR: pair(213),
} } as const satisfies Board;

export function marketOf(board: Board, currency: Currency): Market {
  const live = board.rates[currency];
  return live ? { currency, ...live, source: board.source, asOf: board.asOf } : { currency, ...SNAPSHOT.rates[currency], source: "snapshot", asOf: SNAPSHOT.asOf };
}

// "¥4,800", "₩20,000", "US$60"
export const fxMoney = (currency: Currency) => (amount: number) => `${CURRENCIES[currency].symbol}${yen(amount)}`;
