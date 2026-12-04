import type { Mission, PaymentMethod, Quote, Wallet } from "./types.ts";

// Entirely fictional demo terms, unrelated to any bank, card offer or live rate.
export const TERMS = { rateMilli: 220, cardFeeBps: 150, rewardBps: 100, dailyCashJpy: 2_400, ticketTwdMinor: 1_280_000 } as const;
const QUOTES = { A: { rateMilli: 220, feeTwdMinor: 3_000 }, B: { rateMilli: 225, feeTwdMinor: 0 } } as const;

export const missionDays = (p: { departureDate: string; returnDate: string }) =>
  Math.round((Date.parse(p.returnDate) - Date.parse(p.departureDate)) / 86_400_000) + 1;

// Integer inputs; rounds half up to one TWD cent.
export const jpyToTwdMinor = (jpy: number, rateMilli: number = TERMS.rateMilli) => Math.round(jpy * rateMilli / 10);

export function createQuote(id: "A" | "B", amountJpy: number): Quote {
  const principalTwdMinor = jpyToTwdMinor(amountJpy, QUOTES[id].rateMilli);
  return { id, ...QUOTES[id], amountJpy, principalTwdMinor, totalTwdMinor: principalTwdMinor + QUOTES[id].feeTwdMinor };
}

export const requiredJpy = (m: Mission) => m.cashNeeds.reduce((sum, need) => sum + need.jpy - need.settledJpy, 0);
// Physical cash still missing for the known needs.
export const cashGap = (m: Mission, w: Wallet) => Math.max(0, requiredJpy(m) - w.jpy);
// Yen still to be exchanged; the FX account counts as prepared currency, not as cash.
export const fundingGap = (m: Mission, w: Wallet) => Math.max(0, cashGap(m, w) - w.jpyAccount);

export function budgetSummary(m: Pick<Mission, "budgetTwdMinor" | "spentTwdMinor">, w: Wallet) {
  const remainingTwdMinor = m.budgetTwdMinor === null ? null : m.budgetTwdMinor - m.spentTwdMinor;
  const liquidTwdMinor = Math.max(0, w.twdMinor - w.reserveTwdMinor);
  const availableFundsTwdMinor = liquidTwdMinor + jpyToTwdMinor(w.jpy + w.jpyAccount);
  const spendableTwdMinor = remainingTwdMinor === null ? null : Math.max(0, remainingTwdMinor - w.reserveTwdMinor);
  return { remainingTwdMinor, spendableTwdMinor, liquidTwdMinor, availableFundsTwdMinor,
    spendingLimitTwdMinor: spendableTwdMinor ?? availableFundsTwdMinor };
}

export function paymentCost(amountJpy: number, method: PaymentMethod) {
  const principalTwdMinor = jpyToTwdMinor(amountJpy);
  const bps = (rate: number) => method === "card" ? Math.round(principalTwdMinor * rate / 10_000) : 0;
  const feeTwdMinor = bps(TERMS.cardFeeBps);
  const estimatedRewardTwdMinor = bps(TERMS.rewardBps);
  return { feeTwdMinor, estimatedRewardTwdMinor, chargedTwdMinor: principalTwdMinor + feeTwdMinor,
    estimatedNetTwdMinor: principalTwdMinor + feeTwdMinor - estimatedRewardTwdMinor };
}

// One rule set for both the Money Lens preview and the server-side posting check.
export function comparePayments(amountJpy: number, m: Mission, w: Wallet, cashNeedId: string | null) {
  const budget = budgetSummary(m, w);
  const need = m.cashNeeds.find(item => item.id === cashNeedId);
  const options = (["cash", "card"] as const).map(method => {
    const cost = paymentCost(amountJpy, method);
    const issue = cashNeedId !== null && (!need || amountJpy > need.jpy - need.settledJpy) ? "原定消費必須對應未支應的行程，且不能超過該行程剩餘金額。"
      : cost.chargedTwdMinor > budget.spendingLimitTwdMinor ? `${m.budgetTwdMinor === null ? "可用資金" : "可消費預算"}不足，不能動用緊急預備金。`
      : method === "cash" && w.jpy < amountJpy ? "日圓現金不足，請先換匯並領鈔，或改用其他支付方式。"
      : method === "card" && budget.liquidTwdMinor < cost.chargedTwdMinor ? "可動用台幣不足，無法結算這筆卡片消費。"
      : method === "card" && !(m.security.overseasEnabled && cost.chargedTwdMinor <= m.security.limitTwdMinor) ? "模擬海外交易尚未啟用，或金額超過已授權單筆限額。請先到 Journey 確認安全設定。"
      : null;
    // Cash still missing for the remaining plan after paying this way.
    const gapAfterJpy = Math.max(0, requiredJpy(m) - (need ? amountJpy : 0) - (w.jpy - (method === "cash" ? amountJpy : 0)));
    return { method, ...cost, issue, gapAfterJpy };
  });
  // Prefer preserving planned cash first, then compare estimated net costs.
  const recommended = options.filter(option => !option.issue)
    .sort((a, b) => a.gapAfterJpy - b.gapAfterJpy || a.estimatedNetTwdMinor - b.estimatedNetTwdMinor)[0];
  return { options, recommendedMethod: recommended?.method ?? null };
}
