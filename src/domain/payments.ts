import { assertInteger, budgetSummary, cashGap, jpyToTwdMinor } from "./finance.ts";
import type { PaymentMethod, PurchaseAllocation, Trip, Wallet } from "./types.ts";

// Entirely fictional demo terms, unrelated to any bank or real card offer.
export const MOCK_PAYMENT_TERMS = { version: 1, rateMilli: 220, cardFeeBps: 150, rewardBps: 100 } as const;

function basisPoints(minor: number, bps: number): number {
  const product = minor * bps;
  assertInteger(product, "支付費用");
  return Math.floor(product / 10_000) + (product % 10_000 >= 5_000 ? 1 : 0);
}

export function paymentCost(amountJpy: number, method: PaymentMethod) {
  assertInteger(amountJpy, "商品價格", 1);
  if (method !== "cash" && method !== "card") throw new Error("不支援的支付方式");
  const principalTwdMinor = jpyToTwdMinor(amountJpy, MOCK_PAYMENT_TERMS.rateMilli);
  const feeTwdMinor = method === "card" ? basisPoints(principalTwdMinor, MOCK_PAYMENT_TERMS.cardFeeBps) : 0;
  const estimatedRewardTwdMinor = method === "card" ? basisPoints(principalTwdMinor, MOCK_PAYMENT_TERMS.rewardBps) : 0;
  return {
    principalTwdMinor, feeTwdMinor, estimatedRewardTwdMinor,
    chargedTwdMinor: principalTwdMinor + feeTwdMinor,
    estimatedNetTwdMinor: principalTwdMinor + feeTwdMinor - estimatedRewardTwdMinor,
  };
}

export function comparePayments(amountJpy: number, trip: Trip, wallet: Wallet,
  allocation: PurchaseAllocation, cashNeedId: string | null) {
  const budget = budgetSummary(trip, wallet);
  const need = trip.cashNeeds.find(item => item.id === cashNeedId && item.day >= trip.day);
  const allocationValid = allocation === "extra" ? cashNeedId === null :
    allocation === "planned" && !!need && amountJpy <= need.jpy - need.settledJpy;
  const options = (["cash", "card"] as const).map(method => {
    const cost = paymentCost(amountJpy, method);
    const afterTrip = structuredClone(trip);
    const afterWallet = { ...wallet };
    if (allocation === "planned" && need) {
      afterTrip.cashNeeds.find(item => item.id === need.id)!.settledJpy += amountJpy;
    }
    if (method === "cash") afterWallet.jpy -= amountJpy;
    else afterWallet.twdMinor -= cost.chargedTwdMinor;
    const enoughBudget = cost.chargedTwdMinor <= budget.spendingLimitTwdMinor;
    const enoughFunds = method === "cash" ? wallet.jpy >= amountJpy : budget.liquidTwdMinor >= cost.chargedTwdMinor;
    const securityAllowed = method === "cash" || !trip.cardSecurity ||
      trip.cardSecurity.overseasEnabled && cost.chargedTwdMinor <= trip.cardSecurity.limitTwdMinor;
    const eligible = allocationValid && enoughBudget && enoughFunds && securityAllowed;
    return {
      method, ...cost, eligible, enoughBudget, enoughFunds, securityAllowed,
      gapAfterJpy: enoughFunds && allocationValid ? cashGap(afterTrip, afterWallet) : null,
      budgetAfterTwdMinor: budget.remainingTwdMinor === null ? null : budget.remainingTwdMinor - cost.chargedTwdMinor,
      jpyAfter: method === "cash" ? wallet.jpy - amountJpy : wallet.jpy,
    };
  });
  const available = options.filter(option => option.eligible);
  // Prefer preserving planned cash first, then compare estimated net costs.
  const recommended = available.sort((a, b) => (a.gapAfterJpy! - b.gapAfterJpy!) ||
    a.estimatedNetTwdMinor - b.estimatedNetTwdMinor)[0];
  return { options, recommendedMethod: recommended?.method ?? null, allocationValid };
}
