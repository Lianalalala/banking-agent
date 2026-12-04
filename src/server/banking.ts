import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { budgetSummary, cashGap, comparePayments, createQuote, fundingGap, missionDays, requiredJpy, TERMS } from "../domain/finance.ts";
import { assessTravelIntent, budgetCovered } from "../domain/mission.ts";
import { commandSchema, type DemoState } from "../domain/types.ts";

export class BankingError extends Error {
  status: number;
  constructor(message: string, status = 409) { super(message); this.status = status; }
}

export function createState(): DemoState {
  return { runId: randomUUID(), version: 1, ticket: null, intent: "idle", mission: null, task: null, transactions: [], operations: [],
    // Opening balances already reflect the paid flight ticket.
    wallet: { twdMinor: 1_956_000, jpy: 2_000, jpyAccount: 0, reserveTwdMinor: 500_000 } };
}

// Re-analyse funding after every event that changes needs or balances. Old quotes never carry over.
function plan(state: DemoState, trigger: string) {
  const { mission: m, wallet } = state;
  if (!m) return;
  const at = new Date().toISOString();
  const gapJpy = fundingGap(m, wallet);
  const quotes = gapJpy ? [createQuote("A", gapJpy), createQuote("B", gapJpy)] : [];
  state.task = {
    id: randomUUID(), status: gapJpy ? "awaiting_authorization" : "monitoring", trigger, gapJpy, quotes,
    requiredJpy: requiredJpy(m), heldJpy: wallet.jpy + wallet.jpyAccount,
    recommendedQuoteId: gapJpy && quotes[1].totalTwdMinor < quotes[0].totalTwdMinor ? "B" : "A",
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    events: [{ title: "重新分析旅程資金", detail: `${trigger}；依尚未支應的行程需求與目前錢包分析。`, at },
      ...gapJpy ? [{ title: "完成換匯方案比較", detail: "已比較匯率、手續費與台幣總成本。", at },
        { title: "等待你的授權", detail: "尚未移動任何資金；你可以確認或拒絕。", at }]
      : [m.country === "JP" ? { title: "資金足以支應已知需求", detail: "持續留意新事件。", at }
        : { title: "目的地外幣模型尚未支援", detail: "外幣需求待人工確認；未知不代表需求零元。", at }]],
  };
}

// Mutates the given state. Callers pass a private copy so a failed command changes nothing.
export function apply(state: DemoState, input: unknown): DemoState {
  const parsed = commandSchema.safeParse(input);
  if (!parsed.success) throw new BankingError("操作內容不正確，請確認輸入後重試。", 400);
  const c = parsed.data;
  if (c.runId !== state.runId) throw new BankingError("Demo 已重置，此操作無法執行。");
  const prior = state.operations.find(op => op.idempotencyKey === c.idempotencyKey);
  if (prior) {
    if (!isDeepStrictEqual(prior, c)) throw new BankingError("相同識別碼不可用於不同操作內容。");
    return state; // A retry returns the original result and never posts twice.
  }
  if (c.version !== state.version) throw new BankingError("資料已更新，請確認最新內容後再操作。");
  if (state.operations.length >= 100) throw new BankingError("已達展示操作上限，請重置 Demo。");
  if (c.action === "reset") return createState();

  const { wallet, task } = state;
  const at = new Date().toISOString();
  const mission = () => {
    if (!state.mission) throw new BankingError("旅遊意圖尚未確認或已拒絕；未建立旅程，不能執行金融操作。");
    return state.mission;
  };
  const awaitingTask = () => {
    mission();
    if (task?.status !== "awaiting_authorization") throw new BankingError("此任務已處理或不需授權。");
    return task;
  };

  switch (c.action) {
    case "receive-transaction": {
      if (state.ticket) throw new BankingError("此筆交易已收到。重新展示請重置 Demo。");
      // A notification about an already posted transaction. Never debit again.
      const { possibleTravel, reason } = assessTravelIntent({ category: "Airline", completed: true });
      state.ticket = { id: `SIM-EVENT-${randomUUID()}`, merchant: "Japan Airlines", amountMinor: TERMS.ticketTwdMinor, hint: reason };
      state.intent = possibleTravel ? "pending" : "idle";
      break;
    }
    case "decline-intent":
      if (state.intent !== "pending") throw new BankingError("此交易不在等待旅遊意圖確認狀態。");
      state.intent = "declined";
      break;
    case "create-mission": {
      if (state.intent !== "pending" || !state.ticket) throw new BankingError("請先收到交易通知並確認這是你的旅程。");
      const p = c.profile;
      if (p.budgetTwdMinor !== null && p.budgetTwdMinor < state.ticket.amountMinor + wallet.reserveTwdMinor)
        throw new BankingError("總預算須包含已完成的機票與緊急預備金。", 400);
      const perDayJpy = TERMS.dailyCashJpy * p.travelers.length;
      state.mission = { ...p, id: randomUUID(), spentTwdMinor: state.ticket.amountMinor, budgetReviewed: false,
        cashNeeds: p.country !== "JP" ? [] : Array.from({ length: missionDays(p) }, (_, i) => (
          { id: `day-${i + 1}`, day: i + 1, label: `${p.travelers.length} 人 · 每日 Mock 現金估算`, jpy: perDayJpy, settledJpy: 0 })),
        protection: { travelerInfo: p.travelers.map(() => false), cardBenefits: false, medical: false, baggage: false, reviewedAt: null },
        security: { overseasEnabled: false, limitTwdMinor: 3_000_000 } };
      state.intent = "confirmed";
      // The ticket is assigned to mission spend once; it is not debited again.
      state.transactions.push({ kind: "expense", id: state.ticket.id, title: "Japan Airlines · 已完成機票（外部交易通知）", spentTwdMinor: state.ticket.amountMinor, at });
      plan(state, "已確認旅程：依天數與旅客數估算日圓需求");
      break;
    }
    case "review-budget": {
      const m = mission();
      if (!budgetCovered(m, state)) throw new BankingError("已知外幣需求超過可消費資金，請先調整預算或旅程。");
      m.budgetReviewed = true;
      break;
    }
    case "review-protection": {
      const m = mission();
      if (c.travelerInfo.length !== m.travelers.length) throw new BankingError("保障健檢資料與旅客人數不符。", 400);
      m.protection = { travelerInfo: c.travelerInfo, cardBenefits: c.cardBenefits, medical: c.medical, baggage: c.baggage, reviewedAt: at };
      break;
    }
    case "configure-security":
      mission().security = { overseasEnabled: true, limitTwdMinor: c.limitTwdMinor };
      break;
    case "reject":
      awaitingTask().status = "rejected";
      task!.events.push({ title: "你已拒絕這次換匯", detail: "台幣、日圓與旅遊預算均未變動。", at });
      break;
    case "authorize": {
      const t = awaitingTask(), m = mission();
      // Pricing comes from the server-prepared quote; the client only confirms which one and how much.
      const quote = t.quotes.find(q => q.id === c.quoteId);
      if (!quote || quote.amountJpy !== c.amountJpy || fundingGap(m, wallet) !== quote.amountJpy)
        throw new BankingError("換匯金額與準備方案不一致，或現金需求已變更。");
      if (Date.now() >= Date.parse(t.expiresAt)) throw new BankingError("方案已逾 30 分鐘有效期，請重置 Demo 重新準備。");
      const budget = budgetSummary(m, wallet);
      if (budget.liquidTwdMinor < quote.totalTwdMinor || budget.spendingLimitTwdMinor < quote.feeTwdMinor)
        throw new BankingError("可用台幣或預算不足；緊急預備金不會被動用。");
      wallet.twdMinor -= quote.totalTwdMinor;
      wallet.jpyAccount += quote.amountJpy;
      m.spentTwdMinor += quote.feeTwdMinor; // The principal is an asset conversion, only the fee is an expense.
      state.transactions.push({ ...quote, kind: "exchange", id: `SIM-${randomUUID()}`, quoteId: quote.id, at });
      t.status = "completed";
      t.events.push({ title: "已取得明確授權", detail: `你確認了模擬方案 ${quote.id}。`, at },
        { title: "模擬換匯完成", detail: "日圓外幣帳戶與交易紀錄已更新；僅手續費計入支出。", at });
      break;
    }
    case "withdraw-cash":
      if (c.amountJpy > wallet.jpyAccount || c.amountJpy > cashGap(mission(), wallet))
        throw new BankingError("模擬領鈔金額超過外幣帳戶餘額或實體現金缺口。", 400);
      wallet.jpyAccount -= c.amountJpy;
      wallet.jpy += c.amountJpy;
      state.transactions.push({ kind: "cash-transfer", id: `SIM-CASH-${randomUUID()}`, title: "模擬領鈔 · 外幣帳戶 → 實體現金", amountJpy: c.amountJpy, at });
      break;
    case "purchase": {
      const m = mission();
      const paid = comparePayments(c.amountJpy, m, wallet, c.cashNeedId).options.find(option => option.method === c.method)!;
      if (paid.issue) throw new BankingError(paid.issue);
      if (c.method === "cash") wallet.jpy -= c.amountJpy;
      else wallet.twdMinor -= paid.chargedTwdMinor;
      m.spentTwdMinor += paid.chargedTwdMinor;
      const need = m.cashNeeds.find(item => item.id === c.cashNeedId);
      if (need) need.settledJpy += c.amountJpy;
      // The estimated reward is display-only and never posted.
      state.transactions.push({ kind: "purchase", id: `SIM-BUY-${randomUUID()}`, title: c.title, amountJpy: c.amountJpy, method: c.method,
        planned: !!need, spentTwdMinor: paid.chargedTwdMinor, estimatedRewardTwdMinor: paid.estimatedRewardTwdMinor, at });
      plan(state, `${need ? "原定消費" : "額外購物"}：${c.title}`);
      break;
    }
  }
  state.operations.push(c);
  state.version += 1;
  return state;
}
