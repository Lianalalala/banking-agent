import { LRUCache } from "lru-cache";
import { z } from "zod";
import type { Market } from "../domain/types.ts";

const BOARD_URL = "https://rate.bot.com.tw/xrt/flcsv/0/day";
const REFERENCE_URL = "https://openapi.taifex.com.tw/v1/DailyForeignExchangeRates";
// Bank of Taiwan board on 2026-12-04: spot buy 0.2031, spot sell 0.2071, cash sell 0.2086.
export const SNAPSHOT: Market = { spotSellE5: 20_710, cashSellE5: 20_860, source: "snapshot", asOf: "2026-12-04" };
// How far the board's selling rates sat above its spot mid rate in that snapshot.
const SPREAD = { spotE5: 200, cashE5: 350 };

const rateE5 = z.int().min(5_000).max(100_000); // sanity bounds: 0.05–1.00 TWD per JPY
const e5 = (value: unknown) => Math.round(Number(value) * 100_000);

// Board CSV: "JPY,本行買入,<cash>,<spot>,…,本行賣出,<cash>,<spot>,…"
export function parseBoard(csv: string): Market {
  const row = csv.split(/\r?\n/).find(line => line.startsWith("JPY,"))?.split(",") ?? [];
  const sell = row.indexOf("本行賣出");
  return { cashSellE5: rateE5.parse(e5(row[sell + 1])), spotSellE5: rateE5.parse(e5(row[sell + 2])), source: "bot", asOf: new Date().toISOString() };
}

// Daily reference CSV with USD/TWD and USD/JPY; JPY/TWD is their cross rate, selling rates add the board spread.
export function parseReference(csv: string): Market {
  const [header, ...rows] = csv.trim().split(/\r?\n/).map(line => line.split(","));
  const latest = rows.reduce((a, b) => b[0] > a[0] ? b : a);
  const column = (name: string) => Number(latest[header.findIndex(title => title.includes(name))]);
  const mid = rateE5.parse(e5(column("美元_新台幣") / column("美元_日幣")));
  return { spotSellE5: mid + SPREAD.spotE5, cashSellE5: mid + SPREAD.cashE5, source: "taifex",
    asOf: latest[0].replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3") };
}

async function load(url: string) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(4_000) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.text();
}

// Live board first, daily reference second; null when neither answers with usable data.
export async function fetchMarket(boardUrl = process.env.FX_BOARD_URL ?? BOARD_URL, referenceUrl = process.env.FX_REFERENCE_URL ?? REFERENCE_URL) {
  const [board, reference] = await Promise.allSettled([load(boardUrl).then(parseBoard), load(referenceUrl).then(parseReference)]);
  return board.status === "fulfilled" ? board.value : reference.status === "fulfilled" ? reference.value : null;
}

// Refreshed every 30 seconds by default; requests in between are served from memory. Once the value has expired the
// next request waits for the new one (allowStale off), so a rate change is never served one refresh late.
const cache = new LRUCache<string, Market>({ max: 1, ttl: Number(process.env.FX_RATE_TTL_SECONDS ?? 30) * 1000, allowStale: false,
  fetchMethod: async (_key, last, { options }) => {
    const market = await fetchMarket();
    if (!market) options.ttl = 60_000; // sources are down: keep the last good value and retry in a minute
    return market ?? last ?? SNAPSHOT;
  } });

export const getMarket = async () => await cache.fetch("JPY") ?? SNAPSHOT;
