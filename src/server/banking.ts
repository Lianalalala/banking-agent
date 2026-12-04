import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { budgetSummary, cashGap, cashOutFeeTwdMinor, cheaperRoute, comparePayments, createQuote, fundingGap, missionDays, requiredJpy, TERMS } from "../domain/finance.ts";
import { DAILY_CASH_JPY } from "../domain/sources.ts";
import { assessTravelIntent, insuranceAwareness } from "../domain/mission.ts";
import { commandSchema, type DemoState, type Market } from "../domain/types.ts";

export class BankingError extends Error {
  status: number;
  constructor(message: string, status = 409) { super(message); this.status = status; }
}

const SAMPLES = [["全聯福利中心", 64_200, 5], ["台灣高鐵 · 台北－左營", 149_000, 3], ["Uber Eats", 31_800, 2]] as const;

// The demo opens at the moment the card feed has just shown a flight ticket: the trip plan is offered straight away.
export function createState(market: Market): DemoState {
  const { reason } = assessTravelIntent({ category: "Airline", completed: true });
  return { runId: randomUUID(), version: 1, market, mission: null, task: null, operations: [],
    ticket: { id: `SIM-EVENT-${randomUUID()}`, merchant: "Japan Airlines", amountMinor: TERMS.ticketTwdMinor, hint: reason },
    transactions: SAMPLES.map(([title, amountTwdMinor, daysAgo]) => (
      { kind: "sample" as const, id: `SAMPLE-${randomUUID()}`, title, amountTwdMinor, at: new Date(Date.now() - daysAgo * 86_400_000).toISOString() })),
    // Opening balances already reflect the paid flight ticket and the sample records.
    wallet: { twdMinor: 1_956_000, jpy: 2_000, jpyAccount: 0, reserveTwdMinor: 500_000 } };
}

// Re-analyse funding after every event that changes needs or balances. Old quotes never carry over.
function plan(state: DemoState, trigger: string) {
  const { mission: m, wallet } = state;
  if (!m) return;
  const at = new Date().toISOString();
  const gapJpy = fundingGap(m, wallet);
  const quotes = gapJpy ? [createQuote("A", gapJpy, state.market), createQuote("B", gapJpy, state.market)] : [];
  state.task = {
    id: randomUUID(), status: gapJpy ? "awaiting_authorization" : "monitoring", trigger, gapJpy, quotes,
    requiredJpy: requiredJpy(m), heldJpy: wallet.jpy + wallet.jpyAccount,
    recommendedQuoteId: gapJpy ? cheaperRoute(quotes[0], quotes[1]) : "A",
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    events: [{ title: "重新分析旅程資金", detail: `${trigger}；依尚未支應的行程需求與目前錢包分析。`, at },
      ...gapJpy ? [{ title: "完成換匯方案比較", detail: "比較線上結購與直接領現鈔的總成本。", at },
        { title: "等待你的授權", detail: "尚未移動任何資金；你可以確認或拒絕。", at }]
      : [m.country === "JP" ? { title: "資金足以支應已知需求", detail: "持續留意新事件。", at }
        : { title: "目的地外幣模型尚未支援", detail: "外幣需求待人工確認；未知不代表需求零元。", at }]],
  };
}

// Brings in the latest rates. A rate change or an expired quote re-prices the pending task and bumps the version,
// so anything the user confirmed against the old figures is refused instead of executed at a different price.
export function syncMarket(state: DemoState, market: Market): DemoState {
  const changed = market.spotSellE5 !== state.market.spotSellE5 || market.cashSellE5 !== state.market.cashSellE5;
  const awaiting = state.task?.status === "awaiting_authorization";
  const expired = awaiting && Date.now() >= Date.parse(state.task!.expiresAt);
  state.market = market;
  if (changed || expired) {
    state.version += 1;
    if (awaiting) plan(state, changed ? "牌告匯率更新，重新準備方案" : "報價逾 30 分鐘，依最新匯率重新準備");
  }
  return state;
}

// Mutates the given state. Callers pass a private copy so a failed command changes nothing.
export function apply(state: DemoState, input: unknown, market: Market): DemoState {
  const parsed = commandSchema.safeParse(input);
  if (!parsed.success) throw new BankingError("操作內容不正確，請確認輸入後重試。", 400);
  const c = parsed.data;
  if (c.runId !== state.runId) throw new BankingError("Demo 已重置，此操作無法執行。");
  const prior = state.operations.find(op => op.idempotencyKey === c.idempotencyKey);
  if (prior) {
    if (!isDeepStrictEqual(prior, c)) throw new BankingError("相同識別碼不可用於不同操作內容。");
    return state; // A retry returns the original result and never posts twice.
  }
  syncMarket(state, market);
  if (c.version !== state.version) throw new BankingError("資料或匯率已更新，請確認最新內容後再操作。");
  if (state.operations.length >= 100) throw new BankingError("已達展示操作上限，請重置 Demo。");
  if (c.action === "reset") return createState(market);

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
    case "remove-sample": {
      const kept = state.transactions.filter(t => t.kind !== "sample" || (c.id !== null && t.id !== c.id));
      if (kept.length === state.transactions.length) throw new BankingError("找不到這筆範例紀錄。");
      state.transactions = kept;
      break;
    }
    case "create-mission": {
      if (state.mission) throw new BankingError("旅程已建立；要重新開始請重置 Demo。");
      const p = c.profile;
      if (p.budgetTwdMinor !== null && p.budgetTwdMinor < state.ticket.amountMinor + wallet.reserveTwdMinor)
        throw new BankingError("總預算須包含已完成的機票與緊急預備金。", 400);
      const perDayJpy = DAILY_CASH_JPY * p.travelers.length;
      state.mission = { ...p, id: randomUUID(), spentTwdMinor: state.ticket.amountMinor,
        cashNeeds: p.country !== "JP" ? [] : Array.from({ length: missionDays(p) }, (_, i) => (
          { id: `day-${i + 1}`, day: i + 1, label: `${p.travelers.length} 人 · 每日現金估算`, jpy: perDayJpy, settledJpy: 0 })),
        // The cardholder is assumed to be the first traveller; everyone else is confirmed by the user.
        protection: { confirmedAt: null, cardTier: "standard", travelers: p.travelers.map((_, i) => ({ relation: i ? "other" : "self", ticketOnCard: !i, waived: false })) },
        security: { overseasEnabled: false, limitTwdMinor: 3_000_000 } };
      // The ticket is assigned to mission spend once; it is not debited again.
      state.transactions.push({ kind: "expense", id: state.ticket.id, title: "Japan Airlines · 機票", spentTwdMinor: state.ticket.amountMinor, onCard: true, at });
      plan(state, "已確認旅程：依天數與旅客數估算日圓需求");
      break;
    }
    case "confirm-travelers": {
      const m = mission();
      if (c.travelers.length !== m.travelers.length) throw new BankingError("同行者資料與旅客人數不符。", 400);
      m.protection = { confirmedAt: at, cardTier: c.cardTier, travelers: c.travelers.map(traveler => ({ ...traveler, waived: false })) };
      break;
    }
    case "fill-insurance": {
      const m = mission(), aware = insuranceAwareness(state);
      if (!isDeepStrictEqual(c.travelers, aware.open.map(row => row.index)) || c.premiumTwdMinor !== aware.premiumTwdMinor)
        throw new BankingError("保障狀況或保費已變更，請確認最新內容後再補齊。");
      const budget = budgetSummary(m, wallet, state.market.spotSellE5);
      if (budget.liquidTwdMinor < c.premiumTwdMinor || budget.spendingLimitTwdMinor < c.premiumTwdMinor)
        throw new BankingError("可用台幣或預算不足；緊急預備金不會被動用。");
      wallet.twdMinor -= c.premiumTwdMinor;
      m.spentTwdMinor += c.premiumTwdMinor;
      state.transactions.push({ kind: "insurance", id: `SIM-INS-${randomUUID()}`, source: "hnic", travelers: c.travelers, spentTwdMinor: c.premiumTwdMinor, at,
        title: `旅行綜合保險 · ${c.travelers.map(index => m.travelers[index]).join("、")}` });
      break;
    }
    case "resolve-insurance": {
      const m = mission();
      if (!insuranceAwareness(state).open.some(row => row.index === c.traveler)) throw new BankingError("這位旅客目前沒有待處理的保障缺口。");
      if (c.how === "waived") m.protection.travelers[c.traveler].waived = true;
      else state.transactions.push({ kind: "insurance", id: `SIM-INS-${randomUUID()}`, source: "external", travelers: [c.traveler], spentTwdMinor: 0, at,
        title: `自行投保 · ${m.travelers[c.traveler]}` });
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
      if (budgetSummary(m, wallet, state.market.spotSellE5).liquidTwdMinor < quote.principalTwdMinor)
        throw new BankingError("可用台幣不足；緊急預備金不會被動用。");
      // The principal is an asset conversion, not an expense. A lands in the FX account, B is handed out as notes.
      wallet.twdMinor -= quote.principalTwdMinor;
      if (quote.delivery === "account") wallet.jpyAccount += quote.amountJpy; else wallet.jpy += quote.amountJpy;
      state.transactions.push({ ...quote, kind: "exchange", id: `SIM-${randomUUID()}`, quoteId: quote.id, at });
      t.status = "completed";
      t.events.push({ title: "已取得明確授權", detail: `你確認了方案 ${quote.id}。`, at },
        { title: "模擬換匯完成", detail: quote.delivery === "account" ? "日圓已入外幣帳戶；要用現金再領出。" : "日圓現鈔已領出。", at });
      break;
    }
    case "withdraw-cash": {
      const m = mission(), fee = cashOutFeeTwdMinor(c.amountJpy, state.market);
      if (c.amountJpy > wallet.jpyAccount || c.amountJpy > cashGap(m, wallet))
        throw new BankingError("領鈔金額超過外幣帳戶餘額或實體現金缺口。", 400);
      if (c.feeTwdMinor !== fee) throw new BankingError("匯差手續費已變更，請確認最新金額後再領出。");
      const budget = budgetSummary(m, wallet, state.market.spotSellE5);
      if (budget.liquidTwdMinor < fee || budget.spendingLimitTwdMinor < fee) throw new BankingError("可用台幣或預算不足以支付匯差；緊急預備金不會被動用。");
      wallet.jpyAccount -= c.amountJpy;
      wallet.jpy += c.amountJpy;
      wallet.twdMinor -= fee;
      m.spentTwdMinor += fee; // the spread charged on cash-out is a real cost of the trip
      state.transactions.push({ kind: "cash-transfer", id: `SIM-CASH-${randomUUID()}`, title: "領出日圓現鈔", amountJpy: c.amountJpy, feeTwdMinor: fee, at });
      break;
    }
    case "purchase": {
      const m = mission();
      const paid = comparePayments(c.amountJpy, m, wallet, c.cashNeedId, state.market.spotSellE5).options.find(option => option.method === c.method)!;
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
