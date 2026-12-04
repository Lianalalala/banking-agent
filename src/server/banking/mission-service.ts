import { randomUUID } from "node:crypto";
import type { DemoState } from "../../domain/types.ts";
import type { MissionCommand, TravelMission } from "../../domain/mission-types.ts";
import { missionDays, validMissionProfile } from "../../domain/mission.ts";
import { budgetSummary, cashGap, jpyToTwdMinor } from "../../domain/finance.ts";
import { MockAIProvider } from "../ai/provider.ts";
import { BankingError } from "./errors.ts";

const actions = new Set(["receive-transaction", "respond-travel-intent", "create-mission", "review-mission-budget",
  "set-fx-target", "simulate-fx-tick", "withdraw-jpy-cash", "review-protection", "configure-security"]);
export function isMissionCommand(action: unknown): boolean { return typeof action === "string" && actions.has(action); }

// Canonicalize keys for idempotency without depending on JSON property order.
function signature(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(signature).join(",")}]`;
  if (value && typeof value === "object") {
    const fields = Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${signature(item)}`).join(",");
    return `{${fields}}`;
  }
  return JSON.stringify(value);
}

function missionFor(state: DemoState, id: string, version: number): TravelMission {
  const m = state.bankingJourney.mission;
  if (!m || state.bankingJourney.intent !== "confirmed" || m.id !== id || m.version !== version)
    throw new BankingError("旅程或方案版本已變更，請重新確認。");
  return m;
}

export function applyMissionCommand(state: DemoState, command: MissionCommand, replan: (trigger: string) => void): DemoState {
  const b = state.bankingJourney;
  if (command.runId !== state.runId) throw new BankingError("Demo 已重置，此操作無法執行。");
  if (command.consent !== true || !Number.isSafeInteger(command.version) || command.version < 1 ||
    typeof command.idempotencyKey !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(command.idempotencyKey))
    throw new BankingError("缺少具體授權、版本或有效識別碼。", 400);
  const fingerprint = signature(command);
  const prior = b.operations.find(op => op.id === command.idempotencyKey);
  if (prior) {
    if (prior.signature !== fingerprint) throw new BankingError("相同識別碼不可用於不同操作內容。");
    return state;
  }
  if (command.version !== state.version) throw new BankingError("資料已更新，請重新確認方案。");
  if (b.operations.length >= 100) throw new BankingError("已達展示操作上限，請重置 Demo。");
  const at = new Date().toISOString();
  let trigger = "旅遊金融任務更新";
  switch (command.action) {
    case "receive-transaction": {
      if (b.transaction || b.mission) throw new BankingError("此筆交易已收到。重新展示請使用 Reset Demo。");
      const transaction = { id: `SIM-EVENT-${randomUUID()}`, merchant: "Japan Airlines" as const, category: "Airline" as const,
        amountMinor: 1_280_000, currency: "TWD" as const, status: "completed" as const, simulated: true as const, receivedAt: at };
      const assessment = new MockAIProvider().assessTravelIntent(transaction);
      b.transaction = transaction;
      b.assessment = assessment;
      b.intent = assessment.possibleTravel ? "needs_confirmation" : "idle";
      // A notification about an already posted transaction. Never debit again.
      break;
    }
    case "respond-travel-intent": {
      if (b.intent !== "needs_confirmation" || !b.transaction || command.eventId !== b.transaction.id || typeof command.accepted !== "boolean")
        throw new BankingError("此交易不在等待旅遊意圖確認狀態。");
      b.intent = command.accepted ? "collecting" : "declined";
      break;
    }
    case "create-mission": {
      if (b.intent !== "collecting" || !b.transaction || b.transaction.id !== command.eventId || b.mission)
        throw new BankingError("請先確認這是你的旅程。");
      if (!validMissionProfile(command.profile)) throw new BankingError("請提供有效目的地、1–30 天日期、1–8 位旅客與預算。", 400);
      const p = command.profile;
      if (p.budgetTwdMinor !== null && p.budgetTwdMinor < b.transaction.amountMinor + state.wallet.reserveTwdMinor)
        throw new BankingError("總預算須包含已完成的機票與緊急預備金。", 400);
      const m: TravelMission = { ...structuredClone(p), destination: p.destination.trim(), travelers: p.travelers.map(name => name.trim()),
        id: randomUUID(), version: 1, sourceEventId: b.transaction.id, createdAt: at, budgetReviewedVersion: null,
        protection: { travelerInfo: p.travelers.map(() => false), cardBenefitsReviewed: false, medicalReviewed: false,
          baggageReviewed: false, reviewedAt: null },
        security: { overseasEnabled: false, limitTwdMinor: 3_000_000, version: 1, configuredAt: null } };
      const totalDays = missionDays(p);
      b.mission = m;
      b.intent = "confirmed";
      state.trip = { destination: m.destination, day: 1, totalDays, budgetTwdMinor: m.budgetTwdMinor,
        travelersCount: m.travelers.length,
        spentTwdMinor: b.transaction.amountMinor, planningMode: "planned", dayPlan: null, savedCashNeeds: null,
        fxDelivery: "jpy-account", fxSupported: m.country === "JP",
        cardSecurity: { overseasEnabled: false, limitTwdMinor: m.security.limitTwdMinor },
        cashNeeds: m.country === "JP" ? Array.from({ length: totalDays }, (_, i) => ({ id: `mission-day-${i + 1}`,
          day: i + 1, label: `${m.travelers.length} 人 · 每日 Mock 現金估算`, jpy: 2_400 * m.travelers.length, settledJpy: 0 })) : [] };
      // Historical demo rows remain available, but are outside this new mission.
      // Ticket is assigned to mission spend once; the opening wallet is post-ticket.
      state.transactions.push({ id: b.transaction.id, kind: "expense", missionId: m.id,
        title: "Japan Airlines · 已完成機票（外部交易通知）", spentTwdMinor: b.transaction.amountMinor, at });
      trigger = "已確認旅程：依天數與旅客數估算日圓需求";
      break;
    }
    case "review-mission-budget": {
      const m = missionFor(state, command.missionId, command.missionVersion);
      if (command.budgetTwdMinor !== state.trip.budgetTwdMinor || command.reserveTwdMinor !== state.wallet.reserveTwdMinor ||
        command.budgetTwdMinor !== m.budgetTwdMinor) throw new BankingError("資金配置內容已變更，請重新確認。");
      const budget = budgetSummary(state.trip, state.wallet);
      const needsTwd = jpyToTwdMinor(state.trip.cashNeeds.reduce((sum, n) => sum + Math.max(0, n.jpy - n.settledJpy), 0), 220);
      if (budget.spendingLimitTwdMinor < needsTwd || budget.availableFundsTwdMinor < needsTwd)
        throw new BankingError("已知外幣需求超過可消費資金，請先調整預算或旅程。");
      m.budgetReviewedVersion = m.version;
      trigger = "已確認資金配置與緊急預備金";
      break;
    }
    case "set-fx-target":
      if (!b.mission || b.intent !== "confirmed" || b.mission.country !== "JP") throw new BankingError("請先建立日本旅程。");
      if (!(command.targetRateMilli === null || Number.isSafeInteger(command.targetRateMilli) && command.targetRateMilli >= 100 && command.targetRateMilli <= 400))
        throw new BankingError("目標匯率須介於 0.100 與 0.400 TWD/JPY。", 400);
      b.targetRateMilli = command.targetRateMilli;
      b.targetReached = command.targetRateMilli !== null && b.market.aRateMilli <= command.targetRateMilli;
      trigger = "模擬到價提醒偏好更新（不會自動換匯）";
      break;
    case "simulate-fx-tick": {
      if (!b.mission || b.intent !== "confirmed" || b.mission.country !== "JP") throw new BankingError("請先建立日本旅程。");
      const rates = [220, 218, 222, 219];
      const tick = b.market.tick + 1;
      b.market = { tick, aRateMilli: rates[tick % rates.length], bRateMilli: rates[tick % rates.length] + 5 };
      b.targetReached = b.targetRateMilli !== null && b.market.aRateMilli <= b.targetRateMilli;
      trigger = b.targetReached ? "模擬匯率已達目標；仍需重新確認換匯授權" : "模擬行情更新；舊報價失效";
      break;
    }
    case "withdraw-jpy-cash": {
      missionFor(state, command.missionId, command.missionVersion);
      if (command.currency !== "JPY" || command.feeTwdMinor !== 0 || !Number.isSafeInteger(command.amountJpy) || command.amountJpy < 1 ||
        command.amountJpy > (state.wallet.jpyAccount ?? 0) || command.amountJpy > cashGap(state.trip, state.wallet))
        throw new BankingError("模擬領鈔金額、幣別、費用或帳戶餘額不符。", 400);
      state.wallet.jpyAccount = (state.wallet.jpyAccount ?? 0) - command.amountJpy;
      state.wallet.jpy += command.amountJpy;
      state.transactions.push({ id: `SIM-CASH-${randomUUID()}`, kind: "cash-transfer", simulated: true,
        missionId: b.mission!.id, amountJpy: command.amountJpy, feeTwdMinor: 0, title: "模擬領鈔 · 外幣帳戶 → 實體現金", at });
      trigger = `模擬領鈔 JPY ${command.amountJpy}（帳戶轉現金、展示費用 0）`;
      break;
    }
    case "review-protection": {
      const m = missionFor(state, command.missionId, command.missionVersion);
      if (!Array.isArray(command.travelerInfo) || command.travelerInfo.length !== m.travelers.length ||
        !command.travelerInfo.every(v => typeof v === "boolean") ||
        ![command.cardBenefitsReviewed, command.medicalReviewed, command.baggageReviewed].every(v => typeof v === "boolean"))
        throw new BankingError("保障健檢資料與旅客人數不符。", 400);
      m.protection = { travelerInfo: [...command.travelerInfo], cardBenefitsReviewed: command.cardBenefitsReviewed,
        medicalReviewed: command.medicalReviewed, baggageReviewed: command.baggageReviewed, reviewedAt: at };
      trigger = "保障健檢清單已記錄（不代表已投保或取得保障）";
      break;
    }
    case "configure-security": {
      const m = missionFor(state, command.missionId, command.missionVersion);
      if (command.securityVersion !== m.security.version) throw new BankingError("安全設定版本已變更，請重新確認。");
      if (command.overseasEnabled !== true || !Number.isSafeInteger(command.limitTwdMinor) ||
        command.limitTwdMinor < 100_000 || command.limitTwdMinor > 10_000_000)
        throw new BankingError("請授權啟用模擬海外交易，單筆限額須介於 NT$1,000 與 NT$100,000。", 400);
      m.security = { overseasEnabled: true, limitTwdMinor: command.limitTwdMinor, version: m.security.version + 1, configuredAt: at };
      state.trip.cardSecurity = { overseasEnabled: true, limitTwdMinor: command.limitTwdMinor };
      trigger = "使用者已授權模擬海外交易設定與單筆限額";
      break;
    }
    default: throw new BankingError("不支援的任務操作。", 400);
  }
  b.operations.push({ id: command.idempotencyKey, signature: fingerprint, at, action: command.action });
  state.version += 1;
  if (b.mission) replan(trigger);
  return state;
}
