import type { BankingJourney, MissionProfile, PassportStatus, TravelMission } from "./mission-types.ts";
import type { DemoState } from "./types.ts";
import { budgetSummary, jpyToTwdMinor, remainingCashNeeds } from "./finance.ts";

export function initialBankingJourney(): BankingJourney {
  return { transaction: null, intent: "idle", assessment: null, mission: null,
    market: { aRateMilli: 220, bRateMilli: 225, tick: 0 }, targetRateMilli: null, targetReached: false, operations: [] };
}

export function missionDays(profile: MissionProfile): number {
  return Math.round((Date.parse(profile.returnDate) - Date.parse(profile.departureDate)) / 86_400_000) + 1;
}

export function protectionChecklist(m: TravelMission): string[] {
  const checks = m.travelers.flatMap((name, i) => m.protection.travelerInfo[i] ? [] : [`${name}：保障資料來源待補充（投保狀態未知）`]);
  if (!m.protection.cardBenefitsReviewed) checks.push("信用卡附贈保障：付款條件、適用對象與除外事項待核對");
  if (!m.protection.medicalReviewed) checks.push("海外醫療：保障範圍、條件與文件待核對");
  if (!m.protection.baggageReviewed) checks.push("行李延誤：保障條件與文件待核對");
  return checks;
}

export function validMissionProfile(value: unknown): value is MissionProfile {
  if (!value || typeof value !== "object") return false;
  const p = value as MissionProfile;
  const validDate = (date: unknown): date is string => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
  return (p.country === "JP" || p.country === "other") && typeof p.destination === "string" && p.destination.trim().length > 0 &&
    p.destination.length <= 60 && !/[\u0000-\u001f]/.test(p.destination) &&
    validDate(p.departureDate) && validDate(p.returnDate) && missionDays(p) >= 1 && missionDays(p) <= 30 &&
    Array.isArray(p.travelers) && p.travelers.length >= 1 && p.travelers.length <= 8 &&
    p.travelers.every(name => typeof name === "string" && name.trim().length > 0 && name.length <= 30 && !/[\u0000-\u001f]/.test(name)) &&
    (p.budgetTwdMinor === null || Number.isSafeInteger(p.budgetTwdMinor) && p.budgetTwdMinor >= 1 && p.budgetTwdMinor <= 100_000_000);
}

export function financialPassport(state: DemoState) {
  const m = state.bankingJourney.mission;
  const budget = budgetSummary(state.trip, state.wallet);
  const supported = m?.country === "JP";
  const requiredJpy = remainingCashNeeds(state.trip);
  const funded = state.wallet.jpy + (state.wallet.jpyAccount ?? 0) >= requiredJpy;
  const estimateKnown = supported && (state.trip.planningMode !== "spontaneous" || !!state.trip.dayPlan);
  const requiredTwdMinor = jpyToTwdMinor(requiredJpy, 220);
  const budgetCurrent = m?.budgetReviewedVersion === m?.version && m?.budgetTwdMinor === state.trip.budgetTwdMinor &&
    budget.spendingLimitTwdMinor >= requiredTwdMinor && budget.availableFundsTwdMinor >= requiredTwdMinor;
  const protectionComplete = m && m.protection.reviewedAt && m.protection.travelerInfo.every(Boolean) &&
    m.protection.cardBenefitsReviewed && m.protection.medicalReviewed && m.protection.baggageReviewed;
  const tasks: { id: "Budget" | "Exchange" | "Protection" | "Security"; label: string; status: PassportStatus; detail: string }[] = [
    { id: "Budget", label: "資金配置", status: !m ? "pending" : budgetCurrent ? "completed" : "needs_confirmation",
      detail: !m ? "建立旅程後確認資金與預備金" : budget.remainingTwdMinor === null ? "未設預算，請確認資產與保留資金" : "確認本旅程預算與預備金；機票僅計入一次" },
    { id: "Exchange", label: "外幣準備", status: !m ? "pending" : !estimateKnown ? "pending" : funded ? "completed" : state.task.status === "awaiting_authorization" ? "needs_confirmation" : "in_progress",
      detail: !m ? "確認目的地與日期後估算" : !supported ? "此目的地尚無外幣估算模型，需人工確認" : !estimateKnown ? "尚未選擇活動，外幣需求待估算" : funded ? "日圓資產已備妥；帳戶餘額不等於實體現金" : "依確認行程產生 Mock 需求，等待換匯授權" },
    { id: "Protection", label: "保障健檢", status: !m ? "pending" : protectionComplete ? "completed" : m.protection.reviewedAt ? "in_progress" : "needs_confirmation",
      detail: protectionComplete ? "健檢清單已記錄；不代表已投保或保障有效" : "保障資訊待補充，不等於未投保" },
    { id: "Security", label: "海外交易準備", status: !m ? "pending" : m.security.configuredAt && m.security.overseasEnabled ? "completed" : "needs_confirmation",
      detail: m?.security.configuredAt ? "已記錄經授權的模擬設定" : "海外交易與交易限額需具體授權" },
  ];
  return { tasks, score: tasks.filter(task => task.status === "completed").length * 25 };
}
