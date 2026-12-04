import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { dayNeedId, estimateDay, isDayPreferences, previewDay } from "../src/domain/day-planning.ts";
import { budgetSummary, cashGap, dailyAllowance, previewPurchase, remainingCashNeeds } from "../src/domain/finance.ts";
import type { ConfigureDayCommand, DemoState, PurchaseCommand } from "../src/domain/types.ts";
import { MockBankingService } from "../src/server/banking/mock-banking-service.ts";
import { DemoSessionStore } from "../src/server/session.ts";

const bank = new MockBankingService();
function configure(state: DemoState, overrides: Partial<ConfigureDayCommand> = {}): ConfigureDayCommand {
  return { action: "configure-day", runId: state.runId, version: state.version,
    idempotencyKey: randomUUID(), planningMode: "spontaneous", budgetTwdMinor: null,
    preferences: { origin: "shinjuku", duration: "full-day", activity: "day-trip" }, consent: true, ...overrides };
}
function purchase(state: DemoState, overrides: Partial<PurchaseCommand> = {}): PurchaseCommand {
  return { action: "purchase", runId: state.runId, version: state.version, idempotencyKey: randomUUID(),
    title: "今天的活動", amountJpy: 1000, currency: "JPY", method: "cash", allocation: "planned",
    cashNeedId: dayNeedId(state.trip.day), consent: true, ...overrides };
}

test("remaining-day estimates are deterministic ranges with conservative cash funding", () => {
  const full = estimateDay({ origin: "shinjuku", duration: "full-day", activity: "day-trip" });
  assert.equal(full.costLowJpy, 3800);
  assert.equal(full.costHighJpy, 7000);
  assert.equal(full.cashLowJpy, 1600);
  assert.equal(full.cashHighJpy, 4000);
  assert.deepEqual(estimateDay({ origin: "shinjuku", duration: "full-day", activity: "day-trip" }), full);
  const half = estimateDay({ origin: "shinjuku", duration: "half-day", activity: "neighborhood" });
  assert.equal(half.costLowJpy, 780);
  assert.equal(half.costHighJpy, 1980);
  assert.equal(half.cashHighJpy, 1320);
  const alternative = estimateDay({ origin: "asakusa", duration: "full-day", activity: "day-trip" });
  assert.equal(alternative.costLowJpy, 3900);
  assert.equal(alternative.costHighJpy, 7300);
});

test("invalid preferences are rejected without guessing unknown locations or activity text", () => {
  for (const invalid of [null, [], {}, "去旅行", { origin: "unknown", duration: "full-day", activity: "day-trip" },
    { origin: "shinjuku", duration: "week", activity: "day-trip" },
    { origin: "shinjuku", duration: "full-day", activity: "other" }]) {
    assert.equal(isDayPreferences(invalid), false);
    assert.throws(() => estimateDay(invalid as Parameters<typeof estimateDay>[0]));
  }
});

test("preview replaces unknown future assumptions without modifying itinerary or balances", () => {
  const state = bank.createState();
  const before = structuredClone(state);
  const preview = previewDay(state.trip, state.wallet, configure(state).preferences!);
  assert.equal(preview.costLowTwdMinor, 83600);
  assert.equal(preview.costHighTwdMinor, 154000);
  assert.equal(preview.gapJpy, 2000);
  assert.equal(preview.trip.cashNeeds.length, 1);
  assert.equal(remainingCashNeeds(preview.trip), 4000);
  assert.deepEqual(state, before);
});

test("applying an open day clears fixed future forecasts, unsets budget, and never moves funds", () => {
  const state = bank.createState();
  const before = structuredClone(state);
  const oldAuthorization = { action: "authorize", taskId: state.task.id, version: state.task.version,
    quoteId: "A", amountJpy: 10000, currency: "JPY", consent: true, idempotencyKey: state.task.id };
  bank.apply(state, configure(state));
  assert.equal(state.trip.planningMode, "spontaneous");
  assert.equal(state.trip.budgetTwdMinor, null);
  assert.equal(state.trip.cashNeeds.length, 1);
  assert.equal(state.trip.cashNeeds[0].day, 3);
  assert.deepEqual(state.wallet, before.wallet);
  assert.equal(state.trip.spentTwdMinor, before.trip.spentTwdMinor);
  assert.deepEqual(state.transactions, before.transactions);
  assert.equal(state.task.gapJpy, 2000);
  assert.equal(state.task.recommendedQuoteId, "B");
  assert.equal(state.taskHistory[0].status, "superseded");
  assert.throws(() => bank.apply(state, oldAuthorization), /失效/);
});

test("unset budget exposes wallet funds, never invents a remaining budget or budget percentage", () => {
  const state = bank.createState();
  bank.apply(state, configure(state));
  const funds = budgetSummary(state.trip, state.wallet);
  assert.equal(funds.remainingTwdMinor, null);
  assert.equal(funds.spendableTwdMinor, null);
  assert.equal(funds.availableFundsTwdMinor, 1500000);
  assert.equal(funds.spendingLimitTwdMinor, 1500000);
  assert.equal(dailyAllowance(state.trip, state.wallet).dailyTwdMinor, null);
  assert.equal(dailyAllowance(state.trip, state.wallet).committedTwdMinor, 154000);
  assert.equal(previewPurchase(1000, state.trip, state.wallet).sharePercent, null);
  assert.equal(previewPurchase(1000, state.trip, state.wallet).spendableAfterTwdMinor, null);
});

test("unbudgeted exchange and purchase maintain assets, reserve and expense accounting", () => {
  const state = bank.createState();
  bank.apply(state, configure(state));
  bank.apply(state, { action: "authorize", taskId: state.task.id, version: state.task.version, quoteId: "B",
    amountJpy: 2000, currency: "JPY", consent: true, idempotencyKey: state.task.id });
  assert.equal(state.wallet.twdMinor, 1911000);
  assert.equal(state.wallet.jpy, 4000);
  assert.equal(state.trip.spentTwdMinor, 1000000);
  assert.equal(budgetSummary(state.trip, state.wallet).availableFundsTwdMinor, 1499000);
  bank.apply(state, purchase(state));
  assert.equal(state.wallet.jpy, 3000);
  assert.equal(state.trip.spentTwdMinor, 1022000);
  assert.equal(state.trip.dayPlan?.consumedJpy, 1000);
  assert.equal(remainingCashNeeds(state.trip), 3000);
  assert.equal(cashGap(state.trip, state.wallet), 0);
  assert.equal(dailyAllowance(state.trip, state.wallet).committedTwdMinor, 132000);
  assert.equal(state.wallet.reserveTwdMinor, 500000);
  assert.equal(state.trip.budgetTwdMinor, null);
});

test("unbudgeted expenses still reject unaffordable payments and protect reserve", () => {
  const state = bank.createState();
  bank.apply(state, configure(state));
  const before = structuredClone(state);
  assert.throws(() => bank.apply(state, purchase(state, { amountJpy: 100000, method: "card", allocation: "extra", cashNeedId: null })), /可用資金不足/);
  assert.deepEqual(state, before);
  assert.throws(() => bank.apply(state, purchase(state, { amountJpy: 66000, method: "card", allocation: "extra", cashNeedId: null })), /餘額不足/);
  assert.deepEqual(state, before);
});

test("changing an idea replaces remaining forecast while preserving previously posted purchases", () => {
  const state = bank.createState();
  bank.apply(state, configure(state));
  bank.apply(state, purchase(state, { method: "card" }));
  const wallet = structuredClone(state.wallet);
  const spent = state.trip.spentTwdMinor;
  const transactions = structuredClone(state.transactions);
  bank.apply(state, configure(state, { preferences: { origin: "shinjuku", duration: "half-day", activity: "neighborhood" } }));
  assert.deepEqual(state.wallet, wallet);
  assert.equal(state.trip.spentTwdMinor, spent);
  assert.deepEqual(state.transactions, transactions);
  assert.equal(state.trip.cashNeeds[0].settledJpy, 1000);
  assert.equal(state.trip.cashNeeds[0].jpy, 2320);
  assert.equal(remainingCashNeeds(state.trip), 1320);
  assert.equal(state.task.status, "monitoring");
  assert.equal(state.trip.dayPlan?.consumedJpy, 0);
});

test("returning to planned mode restores saved demand without reversing real ledger events", () => {
  const state = bank.createState();
  bank.apply(state, purchase(state, { method: "card", amountJpy: 100, cashNeedId: "day3-local" }));
  const originalNeeds = structuredClone(state.trip.cashNeeds);
  bank.apply(state, configure(state));
  bank.apply(state, purchase(state, { method: "card", amountJpy: 100 }));
  const wallet = structuredClone(state.wallet);
  const spent = state.trip.spentTwdMinor;
  bank.apply(state, configure(state, { planningMode: "planned", preferences: null, budgetTwdMinor: 3000000 }));
  assert.deepEqual(state.trip.cashNeeds, originalNeeds);
  assert.equal(state.trip.dayPlan, null);
  assert.equal(state.trip.savedCashNeeds, null);
  assert.equal(state.trip.planningMode, "planned");
  assert.equal(state.trip.budgetTwdMinor, 3000000);
  assert.deepEqual(state.wallet, wallet);
  assert.equal(state.trip.spentTwdMinor, spent);
});

test("unknown-day fixture does not claim cash sufficiency and can be reset", () => {
  const initial = bank.createState();
  const state = bank.apply(initial, { action: "load-scenario", runId: initial.runId,
    version: initial.version, scenarioId: "spontaneous", consent: true });
  assert.equal(state.trip.budgetTwdMinor, null);
  assert.equal(state.trip.dayPlan, null);
  assert.deepEqual(state.trip.cashNeeds, []);
  assert.match(state.task.events.at(-1)!.detail, /不能判斷/);
  assert.deepEqual(state.wallet, initial.wallet);
  const reset = bank.apply(state, { action: "reset", runId: state.runId, version: state.version });
  assert.equal(reset.trip.planningMode, "planned");
  assert.equal(reset.trip.budgetTwdMinor, 3000000);
});

test("planning retries are idempotent, including after budget removal and further expense", () => {
  const state = bank.createState();
  const original = configure(state, { budgetTwdMinor: 1600000 });
  bank.apply(state, original);
  const after = structuredClone(state);
  bank.apply(state, original);
  assert.deepEqual(state, after);
  assert.throws(() => bank.apply(state, { ...original, preferences: { ...original.preferences!, activity: "neighborhood" } }), /不同內容/);
  bank.apply(state, configure(state));
  bank.apply(state, purchase(state, { amountJpy: 6000, method: "card", allocation: "extra", cashNeedId: null }));
  const current = structuredClone(state);
  bank.apply(state, original);
  assert.deepEqual(state, current);
  assert.equal(state.trip.budgetTwdMinor, null);
});

test("tampered plans, budget amounts, consent and versions fail atomically", () => {
  for (const override of [
    { preferences: null }, { preferences: [] }, { preferences: { origin: "unknown", duration: "full-day", activity: "day-trip" } },
    { planningMode: "other" }, { planningMode: "planned" },
    { budgetTwdMinor: "3000000" }, { budgetTwdMinor: 1.5 }, { budgetTwdMinor: 0 },
    { budgetTwdMinor: -1 }, { budgetTwdMinor: 1000000 }, { budgetTwdMinor: 100000001 },
    { consent: false }, { version: 99 }, { idempotencyKey: "bad" }, { runId: "other-session" },
  ]) {
    const state = bank.createState();
    const before = structuredClone(state);
    assert.throws(() => bank.apply(state, { ...configure(state), ...override }), JSON.stringify(override));
    assert.deepEqual(state, before);
  }
  const state = bank.createState();
  bank.apply(state, { ...configure(state), estimate: { cashHighJpy: 0 }, cashNeeds: [], quotedGap: 1 });
  assert.equal(state.trip.dayPlan?.estimate.cashHighJpy, 4000);
  assert.equal(state.task.gapJpy, 2000);
});

test("concurrent planning requests and cross-session requests cannot duplicate or leak state", async () => {
  const store = new DemoSessionStore();
  const a = store.open();
  const b = store.open();
  const command = configure(a.state);
  await Promise.all(Array.from({ length: 6 }, () => Promise.resolve().then(() => store.apply(a.id, command))));
  assert.equal(store.read(a.id).travelEvents.length, 1);
  assert.equal(store.read(a.id).trip.budgetTwdMinor, null);
  assert.equal(store.read(b.id).trip.budgetTwdMinor, 3000000);
  assert.throws(() => store.apply(b.id, command));
  const state = store.read(a.id);
  const next = [configure(state), configure(state, { preferences: { origin: "asakusa", duration: "half-day", activity: "food-markets" } })];
  const results = await Promise.allSettled(next.map(item => Promise.resolve().then(() => store.apply(a.id, item))));
  assert.equal(results.filter(item => item.status === "fulfilled").length, 1);
});
