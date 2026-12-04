import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { cashGap, dailyAllowance, remainingCashNeeds } from "../src/domain/finance.ts";
import { comparePayments, paymentCost } from "../src/domain/payments.ts";
import type { AuthorizeCommand, DemoState, ItineraryCommand, PurchaseCommand } from "../src/domain/types.ts";
import { MockBankingService } from "../src/server/banking/mock-banking-service.ts";
import { DemoSessionStore } from "../src/server/session.ts";

const banking = new MockBankingService();
function authorization(state: DemoState): AuthorizeCommand {
  return { action: "authorize", taskId: state.task.id, version: state.task.version,
    quoteId: state.task.recommendedQuoteId, amountJpy: state.task.gapJpy, currency: "JPY",
    consent: true, idempotencyKey: state.task.id };
}
function funded(): DemoState {
  const state = banking.createState();
  return banking.apply(state, authorization(state));
}
function purchase(state: DemoState, overrides: Partial<PurchaseCommand> = {}): PurchaseCommand {
  return { action: "purchase", runId: state.runId, version: state.version,
    idempotencyKey: randomUUID(), title: "額外購物", amountJpy: 4800, currency: "JPY",
    method: "cash", allocation: "extra", cashNeedId: null, consent: true, ...overrides };
}
function itinerary(state: DemoState): ItineraryCommand {
  return { action: "add-itinerary", runId: state.runId, version: state.version,
    idempotencyKey: randomUUID(), eventId: "day4-excursion", consent: true };
}

test("daily discretionary allowance reserves emergency funds and unsettled itinerary", () => {
  const initial = banking.createState();
  assert.deepEqual(dailyAllowance(initial.trip, initial.wallet), {
    remainingDays: 3, committedTwdMinor: 264000, discretionaryTwdMinor: 1236000,
    dailyTwdMinor: 412000, needsExceedBudget: false,
  });
  const state = funded();
  assert.equal(dailyAllowance(state.trip, state.wallet).dailyTwdMinor, 411000);
  banking.apply(state, purchase(state));
  assert.equal(dailyAllowance(state.trip, state.wallet).dailyTwdMinor, 375800);
  const tight = banking.createState();
  tight.trip.spentTwdMinor = 2_400_000;
  assert.equal(dailyAllowance(tight.trip, tight.wallet).dailyTwdMinor, 0);
  assert.equal(dailyAllowance(tight.trip, tight.wallet).needsExceedBudget, true);
});

test("card fees and unposted rewards are separate integer amounts", () => {
  assert.deepEqual(paymentCost(4800, "card"), {
    principalTwdMinor: 105600, feeTwdMinor: 1584, estimatedRewardTwdMinor: 1056,
    chargedTwdMinor: 107184, estimatedNetTwdMinor: 106128,
  });
  assert.equal(paymentCost(1, "card").chargedTwdMinor, 22);
  assert.throws(() => paymentCost(-1, "cash"));
  assert.throws(() => paymentCost(1, "unsupported" as "cash"));
});

test("payment comparison preserves planned cash before minimizing net cost", () => {
  const state = funded();
  const before = structuredClone(state);
  const extra = comparePayments(4800, state.trip, state.wallet, "extra", null);
  assert.equal(extra.recommendedMethod, "card");
  assert.equal(extra.options[0].gapAfterJpy, 4800);
  assert.equal(extra.options[1].gapAfterJpy, 0);
  const planned = comparePayments(1200, state.trip, state.wallet, "planned", "day3-local");
  assert.equal(planned.recommendedMethod, "cash");
  assert.equal(planned.options[0].gapAfterJpy, 0);
  assert.deepEqual(state, before);
});

test("extra cash shopping changes balances once and triggers a cheaper small-amount quote B", () => {
  const state = funded();
  const originalTask = state.task.id;
  banking.apply(state, purchase(state));
  assert.equal(state.wallet.jpy, 7200);
  assert.equal(state.wallet.twdMinor, 1733000);
  assert.equal(state.trip.spentTwdMinor, 1108600);
  assert.equal(state.wallet.reserveTwdMinor, 500000);
  assert.equal(remainingCashNeeds(state.trip), 12000);
  assert.equal(state.task.gapJpy, 4800);
  assert.equal(state.task.status, "awaiting_authorization");
  assert.equal(state.task.recommendedQuoteId, "B");
  assert.equal(state.task.quotes.find(q => q.id === "B")?.totalTwdMinor, 108000);
  assert.equal(state.task.quotes.find(q => q.id === "A")?.totalTwdMinor, 108600);
  assert.notEqual(state.task.id, originalTask);
  assert.equal(state.taskHistory[0].status, "completed");
  const spentBefore = state.trip.spentTwdMinor;
  banking.apply(state, authorization(state));
  assert.equal(state.wallet.jpy, 12000);
  assert.equal(state.wallet.twdMinor, 1625000);
  assert.equal(state.trip.spentTwdMinor, spentBefore);
  assert.equal(state.transactions.filter(t => t.kind === "exchange").length, 2);
});

test("planned cash spend reduces itinerary needs, preventing duplicate funding", () => {
  const state = funded();
  const dailyBefore = dailyAllowance(state.trip, state.wallet).dailyTwdMinor;
  banking.apply(state, purchase(state, { amountJpy: 1200, allocation: "planned", cashNeedId: "day3-local" }));
  assert.equal(state.wallet.jpy, 10800);
  assert.equal(remainingCashNeeds(state.trip), 10800);
  assert.equal(state.trip.cashNeeds[0].settledJpy, 1200);
  assert.equal(cashGap(state.trip, state.wallet), 0);
  assert.equal(state.task.status, "monitoring");
  assert.equal(state.task.quotes.length, 0);
  assert.equal(state.trip.spentTwdMinor, 1029400);
  assert.equal(dailyAllowance(state.trip, state.wallet).dailyTwdMinor, dailyBefore);
});

test("card purchase immediately settles TWD, records full cost, and does not post estimated reward", () => {
  const state = funded();
  banking.apply(state, purchase(state, { method: "card" }));
  assert.equal(state.wallet.jpy, 12000);
  assert.equal(state.wallet.twdMinor, 1625816);
  assert.equal(state.trip.spentTwdMinor, 1110184);
  assert.equal(state.task.status, "monitoring");
  const last = state.transactions.at(-1)!;
  assert.equal(last.kind, "purchase");
  if (last.kind === "purchase") {
    assert.equal(last.estimatedRewardTwdMinor, 1056);
    assert.equal(last.spentTwdMinor, 107184);
  }
});

test("planned card spend supersedes an unsigned quote and invalidates stale authorization", () => {
  const state = banking.createState();
  const oldAuthorization = authorization(state);
  banking.apply(state, purchase(state, { amountJpy: 1200, method: "card", allocation: "planned", cashNeedId: "day3-local" }));
  assert.equal(state.wallet.jpy, 2000);
  assert.equal(state.wallet.twdMinor, 1929204);
  assert.equal(state.task.gapJpy, 8800);
  assert.equal(state.task.version, state.version);
  assert.equal(state.taskHistory[0].status, "superseded");
  const after = structuredClone(state);
  assert.throws(() => banking.apply(state, oldAuthorization), /失效/);
  assert.deepEqual(state, after);
});

test("purchase retries are idempotent even after a new funding task and transaction", () => {
  const state = funded();
  const command = purchase(state);
  banking.apply(state, command);
  banking.apply(state, authorization(state));
  const before = structuredClone(state);
  banking.apply(state, command);
  assert.deepEqual(state, before);
  assert.throws(() => banking.apply(state, { ...command, title: "different" }), /不同內容/);
  assert.throws(() => banking.apply(state, { ...command, method: "card" }), /不同內容/);
  assert.deepEqual(state, before);
});

test("completed exchange retry cannot duplicate its debit after subsequent events", () => {
  const state = banking.createState();
  const command = authorization(state);
  banking.apply(state, command);
  banking.apply(state, purchase(state));
  const before = structuredClone(state);
  banking.apply(state, command);
  assert.deepEqual(state, before);
});

test("invalid purchase amounts, currency, consent, method, allocation and stale versions are rejected atomically", () => {
  const invalid = [
    { amountJpy: 0 }, { amountJpy: -1 }, { amountJpy: 1.1 }, { amountJpy: "4800" }, { amountJpy: 10000001 },
    { currency: "TWD" }, { method: "wire" }, { consent: false }, { consent: "true" },
    { allocation: "other" }, { allocation: "planned", cashNeedId: "missing" },
    { allocation: "planned", cashNeedId: "day3-local" }, { cashNeedId: "day3-local" },
    { title: "" }, { title: "x".repeat(61) }, { title: "\u0000bad" },
    { idempotencyKey: "bad-key" }, { version: 99 }, { runId: "old-run" },
  ];
  for (const override of invalid) {
    const state = funded();
    const before = structuredClone(state);
    assert.throws(() => banking.apply(state, { ...purchase(state), ...override }), JSON.stringify(override));
    assert.deepEqual(state, before);
  }
});

test("insufficient JPY, liquid TWD or spendable budget cannot touch the reserve", () => {
  const noJpy = banking.createState();
  const before = structuredClone(noJpy);
  assert.throws(() => banking.apply(noJpy, purchase(noJpy)), /餘額不足/);
  assert.deepEqual(noJpy, before);
  const noTwd = funded();
  noTwd.wallet.twdMinor = noTwd.wallet.reserveTwdMinor + 100;
  assert.throws(() => banking.apply(noTwd, purchase(noTwd, { method: "card" })), /餘額不足/);
  const noBudget = funded();
  noBudget.trip.spentTwdMinor = noBudget.trip.budgetTwdMinor! - noBudget.wallet.reserveTwdMinor;
  assert.throws(() => banking.apply(noBudget, purchase(noBudget)), /預算不足/);
  assert.equal(comparePayments(4800, noBudget.trip, noBudget.wallet, "extra", null).recommendedMethod, null);
});

test("itinerary event adds forecast only, issues new quotes and never posts expense", () => {
  const state = funded();
  const wallet = structuredClone(state.wallet);
  const spent = state.trip.spentTwdMinor;
  const command = itinerary(state);
  banking.apply(state, command);
  assert.deepEqual(state.wallet, wallet);
  assert.equal(state.trip.spentTwdMinor, spent);
  assert.equal(remainingCashNeeds(state.trip), 16000);
  assert.equal(state.task.gapJpy, 4000);
  assert.equal(state.task.recommendedQuoteId, "B");
  const after = structuredClone(state);
  banking.apply(state, command);
  assert.deepEqual(state, after);
  assert.throws(() => banking.apply(state, itinerary(state)), /已加入/);
  assert.deepEqual(state, after);
});

test("scenario fixtures and reset are explicit, isolated and invalidate previous event requests", () => {
  const initial = banking.createState();
  for (const id of ["baseline", "extra-shopping", "itinerary-change", "authorization-rejected"] as const) {
    const state = banking.apply(initial, { action: "load-scenario", runId: initial.runId,
      version: initial.version, scenarioId: id, consent: true });
    assert.equal(state.scenarioId, id);
    assert.notEqual(state.runId, initial.runId);
    if (id === "extra-shopping" || id === "itinerary-change") {
      assert.equal(state.wallet.jpy, 12000);
      assert.equal(state.receipt?.source, "scenario");
    } else assert.deepEqual(state.wallet, initial.wallet);
    if (id === "authorization-rejected") assert.equal(state.task.status, "rejected");
  }
  assert.throws(() => banking.apply(initial, { action: "load-scenario", runId: initial.runId, version: 1, scenarioId: "invalid", consent: true }));
  assert.throws(() => banking.apply(initial, { action: "load-scenario", runId: initial.runId, version: 1, scenarioId: "extra-shopping", consent: false }));
  const state = funded();
  const command = purchase(state);
  banking.apply(state, command);
  const reset = banking.apply(state, { action: "reset", runId: state.runId, version: state.version });
  assert.equal(reset.travelEvents.length, 0);
  assert.equal(reset.taskHistory.length, 0);
  assert.throws(() => banking.apply(reset, command), /重置/);
});

test("parallel purchase retries post once and remain isolated from another session", async () => {
  const store = new DemoSessionStore();
  const a = store.open();
  const b = store.open();
  const ready = store.apply(a.id, authorization(a.state));
  const command = purchase(ready);
  await Promise.all(Array.from({ length: 8 }, () => Promise.resolve().then(() => store.apply(a.id, command))));
  assert.equal(store.read(a.id).wallet.jpy, 7200);
  assert.equal(store.read(a.id).transactions.filter(item => item.kind === "purchase").length, 1);
  assert.equal(store.read(b.id).wallet.jpy, 2000);
  assert.throws(() => store.apply(b.id, command));
  const current = store.read(a.id);
  const competing = await Promise.allSettled([purchase(current, { amountJpy: 100 }), purchase(current, { amountJpy: 200 })]
    .map(cmd => Promise.resolve().then(() => store.apply(a.id, cmd))));
  assert.equal(competing.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(competing.filter(result => result.status === "rejected").length, 1);
});
