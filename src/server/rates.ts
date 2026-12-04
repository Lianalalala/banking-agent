import { LRUCache } from "lru-cache";
import { z } from "zod";
import { CURRENCIES, SNAPSHOT, type Board, type Currency, type RatePair } from "../domain/destinations.ts";

const BOARD_URL = "https://rate.bot.com.tw/xrt/flcsv/0/day";
const REFERENCE_URL = "https://openapi.taifex.com.tw/v1/DailyForeignExchangeRates";
// How far the board's yen selling rates sat above its spot mid rate in the snapshot.
const SPREAD = { spotE5: 200, cashE5: 350 };

const rateE5 = z.int().min(50).max(10_000_000); // sanity bounds: 0.0005–100 TWD per unit
const e5 = (value: unknown) => Math.round(Number(value) * 100_000);

// Board CSV, one row per currency: "JPY,本行買入,<cash>,<spot>,…,本行賣出,<cash>,<spot>,…". Currencies sold only as
// notes carry a zero spot rate. A currency whose row is missing or unusable is left out; yen must be there.
export function parseBoard(csv: string): Board {
  const rows = new Map(csv.split(/\r?\n/).map(line => line.split(",")).map(row => [row[0], row]));
  const rates: Board["rates"] = {};
  for (const currency of Object.keys(CURRENCIES) as Currency[]) {
    const row = rows.get(currency) ?? [], sell = row.indexOf("本行賣出");
    const cash = rateE5.safeParse(e5(row[sell + 1])), spot = rateE5.safeParse(e5(row[sell + 2]));
    if (sell > 0 && cash.success) rates[currency] = { cashSellE5: cash.data, spotSellE5: spot.success ? spot.data : cash.data, online: spot.success };
  }
  if (!rates.JPY) throw new Error("board without a usable JPY row");
  return { rates, source: "bot", asOf: new Date().toISOString() };
}

// Daily reference CSV with USD/TWD and USD/JPY; JPY/TWD is their cross rate, selling rates add the board spread.
// It prices yen only; every other currency then comes from the snapshot.
export function parseReference(csv: string): Board {
  const [header, ...rows] = csv.trim().split(/\r?\n/).map(line => line.split(","));
  const latest = rows.reduce((a, b) => b[0] > a[0] ? b : a);
  const column = (name: string) => Number(latest[header.findIndex(title => title.includes(name))]);
  const mid = rateE5.parse(e5(column("美元_新台幣") / column("美元_日幣")));
  const JPY: RatePair = { spotSellE5: mid + SPREAD.spotE5, cashSellE5: mid + SPREAD.cashE5, online: true };
  return { rates: { JPY }, source: "taifex", asOf: latest[0].replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3") };
}

async function load(url: string) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(4_000) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.text();
}

// Live board first, daily reference second; null when neither answers with usable data.
export async function fetchBoard(boardUrl = process.env.FX_BOARD_URL ?? BOARD_URL, referenceUrl = process.env.FX_REFERENCE_URL ?? REFERENCE_URL) {
  const [board, reference] = await Promise.allSettled([load(boardUrl).then(parseBoard), load(referenceUrl).then(parseReference)]);
  return board.status === "fulfilled" ? board.value : reference.status === "fulfilled" ? reference.value : null;
}

// Refreshed every 30 seconds by default; requests in between are served from memory. Once the value has expired the
// next request waits for the new one (allowStale off), so a rate change is never served one refresh late.
const cache = new LRUCache<string, Board>({ max: 1, ttl: Number(process.env.FX_RATE_TTL_SECONDS ?? 30) * 1000, allowStale: false,
  fetchMethod: async (_key, last, { options }) => {
    const board = await fetchBoard();
    if (!board) options.ttl = 60_000; // sources are down: keep the last good value and retry in a minute
    return board ?? last ?? SNAPSHOT;
  } });

export const getBoard = async (): Promise<Board> => await cache.fetch("board") ?? SNAPSHOT;
