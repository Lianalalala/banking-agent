import { randomUUID } from "node:crypto";
import { budgetSummary, cashGap, createQuote } from "../../domain/finance.ts";
import type { AuthorizeCommand, DemoCommand, DemoState, ExchangeReceipt } from "../../domain/types.ts";
import { initialTransactions, initialTrip, initialWallet } from "../../mocks/data.ts";
import { MockAIProvider, type AIProvider } from "../ai/provider.ts";
import { transitionTask } from "../agent/state-machine.ts";

export class BankingError extends Error {
  readonly status: number;
  constructor(message: string, publicStatus = 409) {
    super(message);
    this.name = "BankingError";
    this.status = publicStatus;
  }
}

export class MockBankingService {
  createState(provider: AIProvider = new MockAIProvider()): DemoState {
    const trip = initialTrip();
    const wallet = initialWallet();
    const plan = provider.prepareFundingPlan(trip, wallet, 1);
    const at = new Date().toISOString();
    const state: DemoState = {
      runId: randomUUID(), version: 1, mode: "mock", trip, wallet,
      task: {
        id: randomUUID(), status: "detecting", version: 1,
        gapJpy: plan.gapJpy, quotes: plan.quotes,
        recommendedQuoteId: plan.recommendedQuoteId,
        expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        events: [{ status: "detecting", title: "偵測到日圓現金缺口", detail: "依據 Day 3–5 行程與日圓錢包進行分析。", at }],
      },
      transactions: initialTransactions(), receipt: null,
    };
    transitionTask(state.task, "comparing", "完成換匯方案比較", "已比較匯率、手續費與台幣總成本。", at);
    transitionTask(state.task, "awaiting_authorization", "等待你的授權", "尚未移動任何資金；你可以確認或拒絕。", at);
    return state;
  }

  apply(state: DemoState, input: unknown): DemoState {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      throw new BankingError("無效的操作內容。", 400);
    }
    const command = input as DemoCommand;
    if (command.action === "reset") {
      if (command.runId !== state.runId || command.version !== state.version) {
        throw new BankingError("展示資料已更新，請重新整理後再重置。");
      }
      return this.createState();
    }
    if (command.action !== "authorize" && command.action !== "reject") {
      throw new BankingError("不支援的操作。", 400);
    }
    if (command.taskId !== state.task.id || command.version !== state.task.version) {
      throw new BankingError("任務或方案版本已失效，請重新整理。");
    }
    if (command.action === "authorize") {
      return this.authorize(state, command);
    }
    if (state.task.status === "rejected") return state;
    if (state.task.status !== "awaiting_authorization") {
      throw new BankingError("此任務已處理，無法拒絕。");
    }
    transitionTask(state.task, "rejected", "你已拒絕這次換匯", "台幣、日圓與旅遊預算均未變動。", new Date().toISOString());
    state.version += 1;
    return state;
  }

  private authorize(state: DemoState, command: AuthorizeCommand): DemoState {
    if (command.consent !== true || command.currency !== "JPY" ||
        command.idempotencyKey !== state.task.id ||
        !Number.isSafeInteger(command.amountJpy) || command.amountJpy <= 0 ||
        (command.quoteId !== "A" && command.quoteId !== "B")) {
      throw new BankingError("授權、幣別、金額或方案不正確。", 400);
    }
    // Rebuild from trusted pricing, never trust client-supplied rates or totals.
    const quote = createQuote(command.quoteId, state.task.gapJpy, state.task.version);
    if (command.amountJpy !== quote.amountJpy || !state.task.quotes.some(q => q.id === quote.id)) {
      throw new BankingError("換匯金額與準備方案不一致。", 400);
    }
    if (state.task.status === "completed") {
      if (state.receipt?.quoteId !== command.quoteId || state.receipt.amountJpy !== command.amountJpy) {
        throw new BankingError("此任務已用其他方案完成。");
      }
      return state;
    }
    if (state.task.status !== "awaiting_authorization" || state.version !== command.version) {
      throw new BankingError("任務未處於可授權狀態。");
    }
    if (Date.now() >= Date.parse(state.task.expiresAt)) {
      throw new BankingError("方案已逾 30 分鐘有效期，請重置 Demo 重新準備。");
    }
    const budget = budgetSummary(state.trip, state.wallet);
    if (cashGap(state.trip, state.wallet) !== command.amountJpy ||
        budget.liquidTwdMinor < quote.totalTwdMinor ||
        budget.spendableTwdMinor < quote.feeTwdMinor) {
      throw new BankingError("現金需求已變更或可用台幣不足；緊急預備金不會被動用。");
    }
    const at = new Date().toISOString();
    const receipt: ExchangeReceipt = {
      id: `SIM-${randomUUID()}`, kind: "exchange", simulated: true,
      taskId: state.task.id, quoteId: quote.id, version: quote.version,
      currency: "JPY", amountJpy: quote.amountJpy,
      principalTwdMinor: quote.principalTwdMinor, feeTwdMinor: quote.feeTwdMinor,
      totalTwdMinor: quote.totalTwdMinor, rateMilli: quote.rateMilli, at,
    };
    // Intentionally synchronous: validation, authorization and posting form one
    // critical section in this single-process in-memory demo. No await in between.
    transitionTask(state.task, "authorized", "已取得明確授權", `你確認了模擬方案 ${quote.id}。`, at);
    transitionTask(state.task, "executing", "執行模擬換匯", "驗證餘額與方案版本，套用單次交易。", at);
    state.wallet.twdMinor -= quote.totalTwdMinor;
    state.wallet.jpy += quote.amountJpy;
    state.trip.spentTwdMinor += quote.feeTwdMinor;
    state.receipt = receipt;
    state.transactions.push(receipt);
    state.version += 1;
    transitionTask(state.task, "completed", "模擬換匯完成", "日圓錢包與交易紀錄已更新；僅手續費計入支出。", at);
    return state;
  }
}
