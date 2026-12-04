import type { ExchangeQuote, Trip, Wallet } from "./types.ts";
import type { FxMarket } from "./mission-types.ts";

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
  market?: FxMarket,
): ExchangeQuote {
  assertInteger(amountJpy, "換匯金額", 1);
  assertInteger(version, "方案版本", 1);
  const rateMilli = id === "A" ? market?.aRateMilli ?? 220 : market?.bRateMilli ?? 225;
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

export function remainingCashNeeds(trip: Trip): number {
  const required = trip.cashNeeds.reduce((total, need) => {
    assertInteger(need.jpy, "現金需求");
    assertInteger(need.settledJpy, "已支應需求");
    return total + (need.day >= trip.day ? Math.max(0, need.jpy - need.settledJpy) : 0);
  }, 0);
  assertInteger(required, "現金需求合計");
  return required;
}

export function cashGap(trip: Trip, wallet: Wallet): number {
  assertInteger(wallet.jpy, "日圓餘額");
  return Math.max(0, remainingCashNeeds(trip) - wallet.jpy);
}

// Funding an FX account prepares currency, but does not produce physical cash.
export function fundingGap(trip: Trip, wallet: Wallet): number {
  if (trip.fxSupported === false) return 0;
  const account = trip.fxDelivery === "jpy-account" ? wallet.jpyAccount ?? 0 : 0;
  assertInteger(account, "日圓外幣帳戶");
  return Math.max(0, cashGap(trip, wallet) - account);
}

export function dailyAllowance(trip: Trip, wallet: Wallet) {
  const remainingDays = Math.max(1, trip.totalDays - trip.day + 1);
  const { spendableTwdMinor } = budgetSummary(trip, wallet);
  const dayCash = trip.cashNeeds.find(need => need.id === `spontaneous-day-${trip.day}`);
  const dayCashRemaining = dayCash ? Math.max(0, dayCash.jpy - dayCash.settledJpy) : 0;
  const nonCashEstimate = trip.dayPlan ? Math.max(0, trip.dayPlan.estimate.costHighJpy - trip.dayPlan.consumedJpy - dayCashRemaining) : 0;
  const committedTwdMinor = jpyToTwdMinor(remainingCashNeeds(trip) + nonCashEstimate, 220);
  const discretionaryTwdMinor = spendableTwdMinor === null ? null : Math.max(0, spendableTwdMinor - committedTwdMinor);
  return {
    remainingDays, committedTwdMinor, discretionaryTwdMinor,
    dailyTwdMinor: discretionaryTwdMinor === null ? null : Math.floor(discretionaryTwdMinor / remainingDays),
    needsExceedBudget: spendableTwdMinor !== null && committedTwdMinor > spendableTwdMinor,
  };
}

export function budgetSummary(trip: Trip, wallet: Wallet) {
  const remainingTwdMinor = trip.budgetTwdMinor === null ? null : trip.budgetTwdMinor - trip.spentTwdMinor;
  const liquidTwdMinor = Math.max(0, wallet.twdMinor - wallet.reserveTwdMinor);
  const availableFundsTwdMinor = liquidTwdMinor + jpyToTwdMinor(wallet.jpy + (wallet.jpyAccount ?? 0), 220);
  const spendableTwdMinor = remainingTwdMinor === null ? null : Math.max(0, remainingTwdMinor - wallet.reserveTwdMinor);
  return {
    remainingTwdMinor, spendableTwdMinor, liquidTwdMinor, availableFundsTwdMinor,
    spendingLimitTwdMinor: spendableTwdMinor ?? availableFundsTwdMinor,
  };
}

export function previewPurchase(jpy: number, trip: Trip, wallet: Wallet) {
  assertInteger(jpy, "商品價格", 1);
  const twdMinor = jpyToTwdMinor(jpy, 220);
  const { spendableTwdMinor } = budgetSummary(trip, wallet);
  return {
    twdMinor,
    spendableAfterTwdMinor: spendableTwdMinor === null ? null : spendableTwdMinor - twdMinor,
    sharePercent: spendableTwdMinor !== null && spendableTwdMinor > 0 ? twdMinor / spendableTwdMinor * 100 : null,
    exceedsBudget: spendableTwdMinor !== null && twdMinor > spendableTwdMinor,
    enoughJpy: jpy <= wallet.jpy,
  };
}
