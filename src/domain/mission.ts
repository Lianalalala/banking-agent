import { CURRENCIES, fxMoney } from "./destinations.ts";
import type { DemoState, Mission } from "./types.ts";
import { budgetComfort, budgetSummary, fundingGap, fxToTwdMinor, missionDays, requiredFx, TERMS } from "./finance.ts";
import { premiumTwdMinor } from "./sources.ts";

// MockAIProvider: deterministic rules only, no model invocation.
export function assessTravelIntent(event: { category: string; completed: boolean }) {
  const possibleTravel = event.completed && event.category === "Airline";
  return { possibleTravel, reason: possibleTravel ? "機票消費可能代表一趟旅行，細節由你確認。" : "尚無足夠交易情境。" };
}

export function budgetCovered(m: Mission, state: DemoState) {
  const budget = budgetSummary(m, state.wallet, state.market.spotSellE5);
  const needTwdMinor = fxToTwdMinor(requiredFx(m), state.market.spotSellE5);
  return budget.spendingLimitTwdMinor >= needTwdMinor && budget.availableFundsTwdMinor >= needTwdMinor;
}

export const fixedCostTwdMinor = (state: DemoState) => TERMS.ticketTwdMinor + state.wallet.reserveTwdMinor;

// Reads the Wallet records: a ticket on the bank's card brings complimentary cover for the cardholder, spouse and
// unmarried children under 25 whose tickets were also paid with it; an insurance record closes a traveller's gap.
export function insuranceAwareness(state: DemoState) {
  const m = state.mission!;
  const cardTicket = state.transactions.find(item => item.kind === "expense" && item.onCard);
  const rows = m.travelers.map((name, index) => {
    const traveler = m.protection.travelers[index];
    const policy = state.transactions.findLast(item => item.kind === "insurance" && item.travelers.includes(index));
    const cardCovered = !!cardTicket && traveler.ticketOnCard && ["self", "spouse", "child"].includes(traveler.relation);
    const status = !m.protection.confirmedAt ? "unknown" as const : policy?.kind === "insurance" ? policy.source
      : traveler.waived ? "waived" as const : !cardCovered ? "none" as const : m.protection.cardTier === "premium" ? "card-trip" as const : "card-only" as const;
    return { index, name, status };
  });
  // Even the premium cards' whole-trip cover pays for death and disability only, so overseas medical stays a gap.
  const open = rows.filter(row => row.status === "card-only" || row.status === "card-trip" || row.status === "none");
  return { cardTicket, rows, open, premiumTwdMinor: open.length * premiumTwdMinor(missionDays(m)) };
}

export type PassportStatus = "pending" | "needs_confirmation" | "completed";
const yen = (jpy: number) => jpy.toLocaleString("en-US");

// Stamps are derived from server records and balances, never from ticking a box in the UI.
export function financialPassport(state: DemoState) {
  const m = state.mission;
  if (!m) return { score: 0, tasks: ["Budget", "Exchange", "Protection", "Security"].map(id => ({ id, status: "pending" as PassportStatus, detail: "" })) };
  const row = (id: string, done: boolean, detail: string, status: PassportStatus = done ? "completed" : "needs_confirmation") => ({ id, status, detail });
  const gap = fundingGap(m, state.wallet), aware = insuranceAwareness(state), money = fxMoney(m.currency);
  // The comfort scale rests on Japanese survey data, so it is only shown for Japan.
  const comfort = m.budgetTwdMinor === null || m.country !== "JP" ? null
    : budgetComfort(m.budgetTwdMinor, fixedCostTwdMinor(state), missionDays(m), m.travelers.length, state.market.spotSellE5);
  const tasks = [
    row("Budget", budgetCovered(m, state), !budgetCovered(m, state) ? "預算不夠支應估算需求" : comfort
      ? `${{ lean: "偏精省", typical: "一般水準", comfortable: "相當寬裕" }[comfort.level]} · 每人每日 ¥${yen(comfort.dailyJpy)}` : m.budgetTwdMinor === null ? "未設預算，以可用資金評估" : "預算足以支應估算需求"),
    m.dailyCash === null ? row("Exchange", false, "尚未設定每日現金", "pending")
      : row("Exchange", gap === 0, gap ? `還差 ${money(gap)}${state.task?.status === "awaiting_authorization" ? "，方案已備好" : ""}` : `${CURRENCIES[m.currency].name}已備妥`),
    row("Protection", !!m.protection.confirmedAt && !aware.open.length,
      !m.protection.confirmedAt ? "確認同行者，檢查保障" : aware.open.length ? `${aware.open.length} 位旅客有缺口` : "每位旅客都已確認"),
    row("Security", m.security.overseasEnabled, m.security.overseasEnabled ? `海外刷卡已啟用 · 單筆 NT$${yen(m.security.limitTwdMinor / 100)}` : "海外刷卡尚未啟用"),
  ];
  return { tasks, score: tasks.filter(task => task.status === "completed").length * 25 };
}
