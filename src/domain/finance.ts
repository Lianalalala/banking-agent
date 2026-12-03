import type { ExchangeQuote, Trip, Wallet } from "./types.ts";

export function assertInteger(value: number, name: string, minimum = 0): void {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new Error(`${name} 必須是大於等於 ${minimum} 的安全整數`);
  }
}

export function jpyToTwdMinor(jpy: number, rateMilli: number): number {
  assertInteger(jpy, "日圓金額");
  assertInteger(rateMilli, "匯率", 1);
  const product = jpy * rateMilli;
  assertInteger(product, "換算金額");
  // Half up to one TWD cent, without binary floating-point money arithmetic.
  return Math.floor(product / 10) + (product % 10 >= 5 ? 1 : 0);
}

export function createQuote(
  id: "A" | "B",
  amountJpy: number,
  version: number,
): ExchangeQuote {
  assertInteger(amountJpy, "換匯金額", 1);
  assertInteger(version, "方案版本", 1);
  const rateMilli = id === "A" ? 220 : 225;
  const feeTwdMinor = id === "A" ? 3_000 : 0;
  const principalTwdMinor = jpyToTwdMinor(amountJpy, rateMilli);
  const totalTwdMinor = principalTwdMinor + feeTwdMinor;
  assertInteger(totalTwdMinor, "總成本");
  return {
    id,
    label: `模擬方案 ${id}`,
    rateMilli,
    feeTwdMinor,
    amountJpy,
    principalTwdMinor,
    totalTwdMinor,
    version,
  };
}

export function cashGap(trip: Trip, wallet: Wallet): number {
  const required = trip.cashNeeds.reduce((total, need) => {
    assertInteger(need.jpy, "現金需求");
    return total + (need.day >= trip.day ? need.jpy : 0);
  }, 0);
  assertInteger(required, "現金需求合計");
  assertInteger(wallet.jpy, "日圓餘額");
  return Math.max(0, required - wallet.jpy);
}

export function budgetSummary(trip: Trip, wallet: Wallet) {
  const remainingTwdMinor = trip.budgetTwdMinor - trip.spentTwdMinor;
  return {
    remainingTwdMinor,
    spendableTwdMinor: Math.max(0, remainingTwdMinor - wallet.reserveTwdMinor),
    liquidTwdMinor: Math.max(0, wallet.twdMinor - wallet.reserveTwdMinor),
  };
}

export function previewPurchase(jpy: number, trip: Trip, wallet: Wallet) {
  assertInteger(jpy, "商品價格", 1);
  const twdMinor = jpyToTwdMinor(jpy, 220);
  const { spendableTwdMinor } = budgetSummary(trip, wallet);
  return {
    twdMinor,
    spendableAfterTwdMinor: spendableTwdMinor - twdMinor,
    sharePercent: spendableTwdMinor > 0 ? twdMinor / spendableTwdMinor * 100 : null,
    exceedsBudget: twdMinor > spendableTwdMinor,
    enoughJpy: jpy <= wallet.jpy,
  };
}
