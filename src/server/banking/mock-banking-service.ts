import { randomUUID } from "node:crypto";
import { budgetSummary, cashGap, createQuote, fundingGap } from "../../domain/finance.ts";
import { initialBankingJourney } from "../../domain/mission.ts";
import type { FxMarket, MissionCommand } from "../../domain/mission-types.ts";
import { applyMissionCommand, isMissionCommand } from "./mission-service.ts";
import { BankingError } from "./errors.ts";
export { BankingError } from "./errors.ts";
import type { AgentTask, AuthorizeCommand, ConfigureDayCommand, DemoCommand, DemoState, ExchangeReceipt, ItineraryCommand, PurchaseCommand, ScenarioId, Trip, Wallet } from "../../domain/types.ts";
import { comparePayments } from "../../domain/payments.ts";
import { initialTransactions, initialTrip, initialWallet } from "../../mocks/data.ts";
import { MockAIProvider, type AIProvider } from "../ai/provider.ts";
import { transitionTask } from "../agent/state-machine.ts";
import { DEMO_SCENARIOS, EXTRA_ITINERARY } from "../../mocks/scenarios.ts";
import { DAY_ACTIVITIES, dayNeedId, isDayPreferences, previewDay } from "../../domain/day-planning.ts";

export class MockBankingService {
  createState(provider: AIProvider = new MockAIProvider()): DemoState {
    const trip = initialTrip();
    const wallet = initialWallet();
    return {
      runId: randomUUID(), version: 1, mode: "mock", scenarioId: "baseline", trip, wallet,
      task: this.createTask(trip, wallet, 1, "旅程初始分析", provider),
      transactions: initialTransactions(), receipt: null, taskHistory: [], travelEvents: [], bankingJourney: initialBankingJourney(),
    };
  }

  private createTask(trip: Trip, wallet: Wallet, version: number, trigger: string,
    provider: AIProvider = new MockAIProvider(), market?: FxMarket): AgentTask {
    const plan = provider.prepareFundingPlan(trip, wallet, version, market);
    const at = new Date().toISOString();
    const task: AgentTask = {
        id: randomUUID(), status: "detecting", version,
        gapJpy: plan.gapJpy, quotes: plan.quotes,
        recommendedQuoteId: plan.recommendedQuoteId,
        expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        trigger, walletJpyAtAnalysis: wallet.jpy, accountJpyAtAnalysis: wallet.jpyAccount ?? 0,
        delivery: trip.fxDelivery ?? "physical-cash", cashNeedsSnapshot: structuredClone(trip.cashNeeds),
        events: [{ status: "detecting", title: "重新分析旅程資金", detail: `${trigger}；依尚未支應的行程需求與目前錢包分析。`, at }],
    };
    if (plan.gapJpy === 0) {
      const undecided = trip.fxSupported === false || trip.planningMode === "spontaneous" && !trip.dayPlan;
      transitionTask(task, "monitoring", trip.fxSupported === false ? "目的地外幣模型尚未支援" : undecided ? "等待今天的活動資訊" : "資金足以支應已知活動",
        trip.fxSupported === false ? "外幣需求待人工確認；未知不代表需求零元。" : undecided ? "還沒有活動估算，不能判斷現金是否足夠。" : "持續留意新事件；尚未決定的日期不包含在此次估算。", at);
    } else {
      transitionTask(task, "comparing", "完成換匯方案比較", "已比較匯率、手續費與台幣總成本。", at);
      transitionTask(task, "awaiting_authorization", "等待你的授權", "尚未移動任何資金；你可以確認或拒絕。", at);
    }
    return task;
  }

  apply(state: DemoState, input: unknown): DemoState {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      throw new BankingError("無效的操作內容。", 400);
    }
    const command = input as DemoCommand;
    if (isMissionCommand(command.action)) return applyMissionCommand(state, command as MissionCommand,
      trigger => this.refreshTask(state, trigger));
    if (command.action === "reset" || command.action === "load-scenario") {
      if (command.runId !== state.runId || command.version !== state.version) {
        throw new BankingError("展示資料已更新，請重新整理後再重置。");
      }
      if (command.action === "reset") return this.createState();
      if (command.consent !== true || !DEMO_SCENARIOS.some(item => item.id === command.scenarioId)) {
        throw new BankingError("請確認有效的展示情境。", 400);
      }
      return this.createScenario(command.scenarioId);
    }
    if (state.bankingJourney.transaction && state.bankingJourney.intent !== "confirmed" &&
        ["authorize", "purchase", "add-itinerary", "configure-day"].includes(command.action)) {
      throw new BankingError("此交易的旅遊意圖尚未確認或已拒絕；未建立旅程，不能執行金融操作。");
    }
    if (command.action === "purchase") return this.purchase(state, command);
    if (command.action === "add-itinerary") return this.addItinerary(state, command);
    if (command.action === "configure-day") return this.configureDay(state, command);
    if (command.action !== "authorize" && command.action !== "reject") {
      throw new BankingError("不支援的操作。", 400);
    }
    if (command.action === "authorize") {
      return this.authorize(state, command);
    }
    if (command.taskId !== state.task.id || command.version !== state.task.version) {
      throw new BankingError("任務或方案版本已失效，請重新整理。");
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
        command.idempotencyKey !== command.taskId ||
        !Number.isSafeInteger(command.amountJpy) || command.amountJpy <= 0 ||
        (command.quoteId !== "A" && command.quoteId !== "B")) {
      throw new BankingError("授權、幣別、金額或方案不正確。", 400);
    }
    const prior = state.transactions.find((item): item is ExchangeReceipt => item.kind === "exchange" && item.taskId === command.taskId);
    if (prior) {
      if (prior.version !== command.version || prior.amountJpy !== command.amountJpy || prior.quoteId !== command.quoteId ||
          (prior.delivery ?? "physical-cash") !== (command.delivery ?? "physical-cash")) {
        throw new BankingError("此任務已用其他方案完成，不能更改原授權。");
      }
      return state;
    }
    if (command.taskId !== state.task.id || command.version !== state.task.version) {
      throw new BankingError("任務或方案版本已失效，請重新整理。");
    }
    // Rebuild from trusted pricing, never trust client-supplied rates or totals.
    const delivery = state.trip.fxDelivery ?? "physical-cash";
    if ((command.delivery ?? "physical-cash") !== delivery) throw new BankingError("授權的入帳方式與目前方案不符。", 400);
    const quote = createQuote(command.quoteId, state.task.gapJpy, state.task.version, state.bankingJourney.market);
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
    if (fundingGap(state.trip, state.wallet) !== command.amountJpy ||
        budget.liquidTwdMinor < quote.totalTwdMinor ||
        budget.spendingLimitTwdMinor < quote.feeTwdMinor) {
      throw new BankingError("現金需求已變更或可用台幣不足；緊急預備金不會被動用。");
    }
    const at = new Date().toISOString();
    const receipt: ExchangeReceipt = {
      id: `SIM-${randomUUID()}`, kind: "exchange", simulated: true, source: "interactive",
      taskId: state.task.id, quoteId: quote.id, version: quote.version,
      currency: "JPY", amountJpy: quote.amountJpy,
      principalTwdMinor: quote.principalTwdMinor, feeTwdMinor: quote.feeTwdMinor,
      totalTwdMinor: quote.totalTwdMinor, rateMilli: quote.rateMilli, at, delivery,
      missionId: state.bankingJourney.mission?.id,
    };
    // Intentionally synchronous: validation, authorization and posting form one
    // critical section in this single-process in-memory demo. No await in between.
    transitionTask(state.task, "authorized", "已取得明確授權", `你確認了模擬方案 ${quote.id}。`, at);
    transitionTask(state.task, "executing", "執行模擬換匯", "驗證餘額與方案版本，套用單次交易。", at);
    state.wallet.twdMinor -= quote.totalTwdMinor;
    if (delivery === "jpy-account") state.wallet.jpyAccount = (state.wallet.jpyAccount ?? 0) + quote.amountJpy;
    else state.wallet.jpy += quote.amountJpy;
    state.trip.spentTwdMinor += quote.feeTwdMinor;
    state.receipt = receipt;
    state.transactions.push(receipt);
    state.version += 1;
    transitionTask(state.task, "completed", "模擬換匯完成", "日圓錢包與交易紀錄已更新；僅手續費計入支出。", at);
    return state;
  }

  private refreshTask(state: DemoState, trigger: string): void {
    if (state.task.status === "awaiting_authorization") {
      transitionTask(state.task, "superseded", "新事件使舊方案失效", "餘額或行程需求已變更，重新準備方案並等待新授權。", new Date().toISOString());
    }
    state.taskHistory.push(state.task);
    state.task = this.createTask(state.trip, state.wallet, state.version, trigger, new MockAIProvider(), state.bankingJourney.market);
  }

  private eventSignature(command: PurchaseCommand | ItineraryCommand | ConfigureDayCommand): string {
    if (command.action === "configure-day") return JSON.stringify([command.action, command.runId, command.version,
      command.idempotencyKey, command.planningMode, command.preferences?.origin, command.preferences?.duration,
      command.preferences?.activity, command.budgetTwdMinor, command.consent]);
    return JSON.stringify(command.action === "purchase"
      ? [command.action, command.runId, command.version, command.idempotencyKey, command.title,
        command.amountJpy, command.currency, command.method, command.allocation, command.cashNeedId, command.consent]
      : [command.action, command.runId, command.version, command.idempotencyKey, command.eventId, command.consent]);
  }

  private isEventReplay(state: DemoState, command: PurchaseCommand | ItineraryCommand | ConfigureDayCommand): boolean {
    if (command.runId !== state.runId) throw new BankingError("展示資料已重置，舊操作無法執行。");
    if (command.consent !== true || !Number.isSafeInteger(command.version) || command.version < 1 ||
        typeof command.idempotencyKey !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(command.idempotencyKey)) {
      throw new BankingError("請提供有效授權、版本與操作識別碼。", 400);
    }
    const previous = state.travelEvents.find(event => event.command.idempotencyKey === command.idempotencyKey);
    if (previous) {
      if (this.eventSignature(previous.command) !== this.eventSignature(command)) {
        throw new BankingError("相同操作識別碼不能用於不同內容。");
      }
      return true;
    }
    if (command.version !== state.version) throw new BankingError("旅程資料已更新，請重新整理後確認。");
    if (state.travelEvents.length >= 100) throw new BankingError("本次展示事件已達上限，請重置 Demo。");
    return false;
  }

  private purchase(state: DemoState, command: PurchaseCommand): DemoState {
    if (command.currency !== "JPY" || !Number.isSafeInteger(command.amountJpy) || command.amountJpy < 1 || command.amountJpy > 10_000_000 ||
        typeof command.title !== "string" || !command.title.trim() || command.title.length > 60 || /[\u0000-\u001f]/.test(command.title) ||
        (command.method !== "cash" && command.method !== "card") ||
        (command.allocation !== "extra" && command.allocation !== "planned") ||
        !(command.cashNeedId === null || typeof command.cashNeedId === "string")) {
      throw new BankingError("商品金額、幣別、名稱、支付方式或消費歸屬不正確。", 400);
    }
    if (this.isEventReplay(state, command)) return state;
    const comparison = comparePayments(command.amountJpy, state.trip, state.wallet, command.allocation, command.cashNeedId);
    const selected = comparison.options.find(option => option.method === command.method)!;
    const security = state.bankingJourney.mission?.security;
    if (command.method === "card" && security && (!security.overseasEnabled || selected.chargedTwdMinor > security.limitTwdMinor))
      throw new BankingError("本旅程模擬卡片尚未啟用海外交易，或金額超過已授權限額。");
    if (!selected.securityAllowed) throw new BankingError("模擬海外交易尚未啟用，或本次金額超過已授權單筆限額。請先到 Journey 確認安全設定。");
    if (!comparison.allocationValid) throw new BankingError("原定消費必須對應未支應的行程，且不能超過該行程剩餘金額。", 400);
    if (!selected.enoughBudget) throw new BankingError(state.trip.budgetTwdMinor === null ? "可用資金不足，不能動用緊急預備金。" : "可消費預算不足，不能動用緊急預備金。");
    if (!selected.enoughFunds) throw new BankingError("選定支付方式的餘額不足，請比較其他方式或先補足日圓。");
    const before = cashGap(state.trip, state.wallet);
    const at = new Date().toISOString();
    const accepted: PurchaseCommand = {
      action: "purchase", runId: command.runId, version: command.version,
      idempotencyKey: command.idempotencyKey, title: command.title, amountJpy: command.amountJpy,
      currency: "JPY", method: command.method, allocation: command.allocation,
      cashNeedId: command.cashNeedId, consent: true,
    };
    if (command.method === "cash") state.wallet.jpy -= command.amountJpy;
    else state.wallet.twdMinor -= selected.chargedTwdMinor;
    state.trip.spentTwdMinor += selected.chargedTwdMinor;
    if (command.allocation === "planned") {
      state.trip.cashNeeds.find(need => need.id === command.cashNeedId)!.settledJpy += command.amountJpy;
      if (state.trip.dayPlan && command.cashNeedId === dayNeedId(state.trip.day)) {
        state.trip.dayPlan.consumedJpy += command.amountJpy;
      }
    }
    state.transactions.push({
      id: `SIM-BUY-${randomUUID()}`, kind: "purchase", simulated: true,
      missionId: state.bankingJourney.mission?.id,
      title: command.title.trim(), at, amountJpy: command.amountJpy, method: command.method,
      allocation: command.allocation, cashNeedId: command.cashNeedId,
      spentTwdMinor: selected.chargedTwdMinor, feeTwdMinor: selected.feeTwdMinor,
      estimatedRewardTwdMinor: selected.estimatedRewardTwdMinor, command: accepted,
    });
    const after = cashGap(state.trip, state.wallet);
    state.travelEvents.push({
      id: randomUUID(), kind: "purchase", title: command.allocation === "extra" ? "額外消費已入帳" : "原定行程消費已入帳",
      detail: `${command.title.trim()} · ${command.method === "cash" ? "日圓現金" : "模擬信用卡即時結算"}；${command.allocation === "planned" ? "同步扣除對應的待支應需求。" : "重新評估剩餘預算與現金需求。"}`,
      at, gapBeforeJpy: before, gapAfterJpy: after, command: accepted,
    });
    state.version += 1;
    this.refreshTask(state, `${command.allocation === "extra" ? "額外購物" : "原定消費"}：${command.title.trim()}`);
    return state;
  }

  private addItinerary(state: DemoState, command: ItineraryCommand): DemoState {
    if (command.eventId !== EXTRA_ITINERARY.id) throw new BankingError("不支援的模擬行程。", 400);
    if (this.isEventReplay(state, command)) return state;
    if (state.trip.cashNeeds.some(need => need.id === EXTRA_ITINERARY.id)) throw new BankingError("這個行程已加入，不會重複增加需求。");
    const before = cashGap(state.trip, state.wallet);
    state.trip.cashNeeds.push({ ...EXTRA_ITINERARY });
    const accepted: ItineraryCommand = { action: "add-itinerary", runId: command.runId, version: command.version,
      idempotencyKey: command.idempotencyKey, eventId: EXTRA_ITINERARY.id, consent: true };
    state.travelEvents.push({ id: randomUUID(), kind: "itinerary", title: "新增 Day 4 模擬行程",
      detail: "額外預留日圓 ¥4,000；僅更新預測，不扣款、不計為已支出。", at: new Date().toISOString(),
      gapBeforeJpy: before, gapAfterJpy: cashGap(state.trip, state.wallet), command: accepted });
    state.version += 1;
    this.refreshTask(state, "臨時增加 Day 4 行程");
    return state;
  }

  private createScenario(id: ScenarioId): DemoState {
    const state = this.createState();
    state.scenarioId = id;
    if (id === "extra-shopping" || id === "itinerary-change") {
      // A disclosed fixture representing a previously authorized transaction,
      // not an agent executing a new bank operation without confirmation.
      this.authorize(state, { action: "authorize", taskId: state.task.id, version: state.task.version,
        quoteId: "A", amountJpy: state.task.gapJpy, currency: "JPY", consent: true, idempotencyKey: state.task.id });
      state.receipt!.source = "scenario";
      state.task.trigger = "情境預載・既有模擬換匯";
    } else if (id === "authorization-rejected") {
      this.apply(state, { action: "reject", taskId: state.task.id, version: state.task.version });
      state.task.trigger = "情境預載・已拒絕授權";
    } else if (id === "spontaneous") {
      state.trip.savedCashNeeds = structuredClone(state.trip.cashNeeds);
      state.trip.cashNeeds = [];
      state.trip.planningMode = "spontaneous";
      state.trip.budgetTwdMinor = null;
      state.task = this.createTask(state.trip, state.wallet, state.version, "尚未決定今天的活動");
    }
    return state;
  }

  private configureDay(state: DemoState, command: ConfigureDayCommand): DemoState {
    if ((command.planningMode !== "planned" && command.planningMode !== "spontaneous") ||
        (command.planningMode === "spontaneous" ? !isDayPreferences(command.preferences) : command.preferences !== null) ||
        !(command.budgetTwdMinor === null || (Number.isSafeInteger(command.budgetTwdMinor) &&
          command.budgetTwdMinor > 0 && command.budgetTwdMinor <= 100_000_000))) {
      throw new BankingError("請選擇有效的活動與預算。總預算需涵蓋已支出與預備金，或選擇先不設預算。", 400);
    }
    if (this.isEventReplay(state, command)) return state;
    if (command.budgetTwdMinor !== null && command.budgetTwdMinor < state.trip.spentTwdMinor + state.wallet.reserveTwdMinor) {
      throw new BankingError("總預算需涵蓋已支出與預備金，或選擇先不設預算。", 400);
    }
    const before = cashGap(state.trip, state.wallet);
    if (command.planningMode === "spontaneous") {
      const preferences = command.preferences!;
      const preview = previewDay(state.trip, state.wallet, preferences);
      if (state.trip.planningMode === "planned") state.trip.savedCashNeeds = structuredClone(state.trip.cashNeeds);
      state.trip.cashNeeds = preview.trip.cashNeeds;
      state.trip.dayPlan = preview.trip.dayPlan;
    } else {
      if (state.trip.planningMode === "spontaneous") state.trip.cashNeeds = structuredClone(state.trip.savedCashNeeds ?? []);
      state.trip.dayPlan = null;
      state.trip.savedCashNeeds = null;
    }
    state.trip.planningMode = command.planningMode;
    state.trip.budgetTwdMinor = command.budgetTwdMinor;
    const mission = state.bankingJourney.mission;
    if (mission && mission.budgetTwdMinor !== command.budgetTwdMinor) {
      mission.budgetTwdMinor = command.budgetTwdMinor;
      mission.version += 1;
      mission.budgetReviewedVersion = null;
    }
    const accepted: ConfigureDayCommand = { action: "configure-day", runId: command.runId, version: command.version,
      idempotencyKey: command.idempotencyKey, planningMode: command.planningMode,
      preferences: command.preferences ? { origin: command.preferences.origin, duration: command.preferences.duration, activity: command.preferences.activity } : null,
      budgetTwdMinor: command.budgetTwdMinor, consent: true };
    const title = command.planningMode === "spontaneous" ? "已更新今天的想法" : "已沿用原定行程";
    const activity = command.preferences ? DAY_ACTIVITIES.find(item => item.id === command.preferences!.activity)!.label : "原定行程";
    state.travelEvents.push({ id: randomUUID(), kind: "day-plan", title,
      detail: `${activity}；${command.budgetTwdMinor === null ? "未設定預算，依可用資金分析" : "使用明確設定的預算"}。僅更新預測，不扣款；未決定的日期不估算為零費用。`,
      at: new Date().toISOString(), gapBeforeJpy: before, gapAfterJpy: cashGap(state.trip, state.wallet), command: accepted });
    state.version += 1;
    if (command.planningMode === "spontaneous") state.scenarioId = "spontaneous";
    else if (state.scenarioId === "spontaneous") state.scenarioId = "baseline";
    this.refreshTask(state, `${title}・${activity}（模擬估算）`);
    return state;
  }
}
