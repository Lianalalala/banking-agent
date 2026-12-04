import type { DemoState, Mission } from "./types.ts";
import { budgetSummary, fundingGap, jpyToTwdMinor, requiredJpy } from "./finance.ts";

// MockAIProvider: deterministic rules only, no model invocation.
export function assessTravelIntent(event: { category: string; completed: boolean }) {
  const possibleTravel = event.completed && event.category === "Airline";
  return { possibleTravel, reason: possibleTravel
    ? "已完成的航空類交易可能與旅行有關。目的地、日期及同行人數仍需由你確認。"
    : "尚無足夠交易情境，無法確認旅遊需求。" };
}

export function protectionChecklist(m: Mission): string[] {
  const p = m.protection;
  return [
    ...m.travelers.flatMap((name, i) => p.travelerInfo[i] ? [] : [`${name}：保障資料來源待補充（投保狀態未知）`]),
    ...p.cardBenefits ? [] : ["信用卡附贈保障：付款條件、適用對象與除外事項待核對"],
    ...p.medical ? [] : ["海外醫療：保障範圍、條件與文件待核對"],
    ...p.baggage ? [] : ["行李延誤：保障條件與文件待核對"],
  ];
}

export function budgetCovered(m: Mission, state: DemoState) {
  const budget = budgetSummary(m, state.wallet);
  const needTwdMinor = jpyToTwdMinor(requiredJpy(m));
  return budget.spendingLimitTwdMinor >= needTwdMinor && budget.availableFundsTwdMinor >= needTwdMinor;
}

export type PassportStatus = "pending" | "in_progress" | "needs_confirmation" | "completed";

// Stamps are derived from server records and balances, never from ticking a box in the UI.
export function financialPassport(state: DemoState) {
  const m = state.mission;
  const row = (id: string, label: string, status: PassportStatus, detail: string) => ({ id, label, status: m ? status : "pending", detail });
  const supported = m?.country === "JP";
  const funded = !!m && fundingGap(m, state.wallet) === 0;
  const tasks = [
    row("Budget", "資金配置", m?.budgetReviewed && budgetCovered(m, state) ? "completed" : "needs_confirmation",
      !m ? "建立旅程後確認資金與預備金" : m.budgetTwdMinor === null ? "未設預算，請確認資產與保留資金" : "確認本旅程預算與預備金；機票僅計入一次"),
    row("Exchange", "外幣準備", !supported ? "pending" : funded ? "completed" : state.task?.status === "awaiting_authorization" ? "needs_confirmation" : "in_progress",
      !m ? "確認目的地與日期後估算" : !supported ? "此目的地尚無外幣估算模型，需人工確認" : funded ? "日圓資產已備妥；帳戶餘額不等於實體現金" : "依確認行程產生 Mock 需求，等待換匯授權"),
    row("Protection", "保障健檢", m?.protection.reviewedAt ? protectionChecklist(m).length ? "in_progress" : "completed" : "needs_confirmation",
      m?.protection.reviewedAt && !protectionChecklist(m).length ? "健檢清單已記錄；不代表已投保或保障有效" : "保障資訊待補充，不等於未投保"),
    row("Security", "海外交易準備", m?.security.overseasEnabled ? "completed" : "needs_confirmation",
      m?.security.overseasEnabled ? "已記錄經授權的模擬設定" : "海外交易與交易限額需具體授權"),
  ];
  return { tasks, score: tasks.filter(task => task.status === "completed").length * 25 };
}
