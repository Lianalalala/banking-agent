import { DAILY_ESSENTIALS_JPY, DAILY_SPEND_JPY, TAIWAN_LEISURE, toHundred } from "./sources.ts";
import { CURRENCIES } from "./destinations.ts";
import type { Market, Mission, PaymentMethod, Quote, Wallet } from "./types.ts";

// Card terms: the 1.5% overseas fee is the usual Taiwanese issuer charge and the 2% reward is the bank's cashback card
// rate for overseas spending (see SOURCES). The flight ticket is simulated.
export const TERMS = { cardFeeBps: 150, rewardBps: 200, ticketTwdMinor: 1_280_000 } as const;
// The bank's FX terms (see SOURCES.fxFees): withdrawing notes from the FX account costs the cash-minus-spot spread,
// at least NT$100. No online-purchase discount is applied; set onlineDiscountE5 if the bank confirms one.
export const FX = { onlineDiscountE5: 0, cashOutMinFeeTwdMinor: 10_000, atmDailyLimitTwdMinor: 10_000_000 } as const;

export const missionDays = (p: { departureDate: string; returnDate: string }) =>
  Math.round((Date.parse(p.returnDate) - Date.parse(p.departureDate)) / 86_400_000) + 1;

// Integer inputs; rounds half up to one TWD cent.
export const fxToTwdMinor = (amountFx: number, rateE5: number) => Math.round(amountFx * rateE5 / 1000);

export const cashOutFeeTwdMinor = (amountFx: number, market: Market) =>
  Math.max(FX.cashOutMinFeeTwdMinor, fxToTwdMinor(amountFx, market.cashSellE5 - market.spotSellE5));

// Recommend the online route only when it is cheaper by at least NT$1; on a tie, taking notes directly is one step fewer.
export const cheaperRoute = (a: Quote, b: Quote) => a.totalTwdMinor + 100 <= b.totalTwdMinor ? a.id : b.id;
export const recommendedQuote = (quotes: Quote[]) => quotes.length === 2 ? cheaperRoute(quotes[0], quotes[1]) : "B";

// A exists only where the board quotes a spot rate. B is the FX ATM for the currencies it stocks, a counter otherwise.
export function createQuote(id: "A" | "B", amountFx: number, market: Market): Quote {
  const plan = id === "A"
    ? { basis: "線上結購 · 即期匯率", delivery: "account" as const, rateE5: market.spotSellE5 - FX.onlineDiscountE5, cashOutFeeTwdMinor: cashOutFeeTwdMinor(amountFx, market) }
    : { basis: `${CURRENCIES[market.currency].atm ? "外幣 ATM" : "臨櫃買現鈔"} · 現鈔匯率`, delivery: "cash" as const, rateE5: market.cashSellE5, cashOutFeeTwdMinor: 0 };
  const principalTwdMinor = fxToTwdMinor(amountFx, plan.rateE5);
  return { id, ...plan, amountFx, principalTwdMinor, totalTwdMinor: principalTwdMinor + plan.cashOutFeeTwdMinor };
}
export const createQuotes = (amountFx: number, market: Market) => [...market.online ? [createQuote("A", amountFx, market)] : [], createQuote("B", amountFx, market)];

export const requiredFx = (m: Mission) => m.cashNeeds.reduce((sum, need) => sum + need.amount - need.settledFx, 0);
// Physical cash still missing for the known needs.
export const cashGap = (m: Mission, w: Wallet) => Math.max(0, requiredFx(m) - w.cash);
// Foreign currency still to be exchanged; the FX account counts as prepared currency, not as cash.
export const fundingGap = (m: Mission, w: Wallet) => Math.max(0, cashGap(m, w) - w.fxAccount);

// Foreign holdings and prices are valued at the spot selling rate (the cash rate where no spot rate is quoted).
export function budgetSummary(m: Pick<Mission, "budgetTwdMinor" | "spentTwdMinor">, w: Wallet, rateE5: number) {
  const remainingTwdMinor = m.budgetTwdMinor === null ? null : m.budgetTwdMinor - m.spentTwdMinor;
  const liquidTwdMinor = Math.max(0, w.twdMinor - w.reserveTwdMinor);
  const availableFundsTwdMinor = liquidTwdMinor + fxToTwdMinor(w.cash + w.fxAccount, rateE5);
  const spendableTwdMinor = remainingTwdMinor === null ? null : Math.max(0, remainingTwdMinor - w.reserveTwdMinor);
  return { remainingTwdMinor, spendableTwdMinor, liquidTwdMinor, availableFundsTwdMinor,
    spendingLimitTwdMinor: spendableTwdMinor ?? availableFundsTwdMinor };
}

export function paymentCost(amountFx: number, method: PaymentMethod, rateE5: number) {
  const principalTwdMinor = fxToTwdMinor(amountFx, rateE5);
  const bps = (rate: number) => method === "card" ? Math.round(principalTwdMinor * rate / 10_000) : 0;
  const feeTwdMinor = bps(TERMS.cardFeeBps);
  const estimatedRewardTwdMinor = bps(TERMS.rewardBps);
  return { feeTwdMinor, estimatedRewardTwdMinor, chargedTwdMinor: principalTwdMinor + feeTwdMinor,
    estimatedNetTwdMinor: principalTwdMinor + feeTwdMinor - estimatedRewardTwdMinor };
}

// One rule set for both the Money Lens preview and the server-side posting check.
export function comparePayments(amountFx: number, m: Mission, w: Wallet, cashNeedId: string | null, rateE5: number) {
  const budget = budgetSummary(m, w, rateE5);
  const need = m.cashNeeds.find(item => item.id === cashNeedId);
  const options = (["cash", "card"] as const).map(method => {
    const cost = paymentCost(amountFx, method, rateE5);
    const issue = cashNeedId !== null && (!need || amountFx > need.amount - need.settledFx) ? "原定消費必須對應未支應的行程，且不能超過該行程剩餘金額。"
      : cost.chargedTwdMinor > budget.spendingLimitTwdMinor ? `${m.budgetTwdMinor === null ? "可用資金" : "可消費預算"}不足，不能動用緊急預備金。`
      : method === "cash" && w.cash < amountFx ? `${CURRENCIES[w.currency].name}現金不足，請先換匯並領鈔，或改用其他支付方式。`
      : method === "card" && budget.liquidTwdMinor < cost.chargedTwdMinor ? "可動用台幣不足，無法結算這筆卡片消費。"
      : method === "card" && !(m.security.overseasEnabled && cost.chargedTwdMinor <= m.security.limitTwdMinor) ? "模擬海外交易尚未啟用，或金額超過已授權單筆限額。請先到 Journey 確認安全設定。"
      : null;
    // Cash still missing for the remaining plan after paying this way.
    const gapAfterFx = Math.max(0, requiredFx(m) - (need ? amountFx : 0) - (w.cash - (method === "cash" ? amountFx : 0)));
    return { method, ...cost, issue, gapAfterFx };
  });
  // Prefer preserving planned cash first, then compare estimated net costs.
  const recommended = options.filter(option => !option.issue)
    .sort((a, b) => a.gapAfterFx - b.gapAfterFx || a.estimatedNetTwdMinor - b.estimatedNetTwdMinor)[0];
  return { options, recommendedMethod: recommended?.method ?? null };
}

// Where a budget sits against what visitors from Taiwan actually spend. The "typical" band is centred on the survey
// average; its lower edge is the average lodging + food + transport, its upper edge mirrors that distance.
export const COMFORT_BANDS = { typicalFromJpy: DAILY_ESSENTIALS_JPY, comfortableFromJpy: 2 * DAILY_SPEND_JPY - DAILY_ESSENTIALS_JPY, scaleJpy: 2 * DAILY_SPEND_JPY };

export function budgetComfort(budgetTwdMinor: number, fixedTwdMinor: number, days: number, people: number, rateE5: number) {
  // Per person per day in Japan, once the flight ticket and the emergency reserve are set aside.
  const dailyJpy = Math.max(0, Math.round((budgetTwdMinor - fixedTwdMinor) * 1000 / rateE5 / (days * people)));
  const ratio = dailyJpy / DAILY_SPEND_JPY;
  // The same split as the average trip: lodging per night, everything else per day.
  const share = (tripJpy: number, units: number) => toHundred(tripJpy / units * ratio);
  const nights = TAIWAN_LEISURE.averageNights, tripDays = nights + 1;
  return { dailyJpy, percent: Math.round(ratio * 100),
    level: dailyJpy < COMFORT_BANDS.typicalFromJpy ? "lean" as const : dailyJpy < COMFORT_BANDS.comfortableFromJpy ? "typical" as const : "comfortable" as const,
    lodgingPerNightJpy: share(TAIWAN_LEISURE.lodgingJpy, nights), foodPerDayJpy: share(TAIWAN_LEISURE.foodJpy, tripDays),
    transportPerDayJpy: share(TAIWAN_LEISURE.transportJpy, tripDays), experiencePerDayJpy: share(TAIWAN_LEISURE.entertainmentJpy, tripDays),
    shoppingPerDayJpy: share(TAIWAN_LEISURE.shoppingJpy, tripDays) };
}

// What is left to spend, spread over the days still ahead: the in-trip guard against overspending.
export function dailyAllowance(m: Mission, w: Wallet, rateE5: number, today: string) {
  const daysLeft = today < m.departureDate ? missionDays(m) : Math.max(1, missionDays({ departureDate: today, returnDate: m.returnDate }));
  const leftTwdMinor = budgetSummary(m, w, rateE5).spendingLimitTwdMinor;
  return { daysLeft, leftTwdMinor, perDayTwdMinor: Math.floor(leftTwdMinor / daysLeft / 100) * 100 };
}
