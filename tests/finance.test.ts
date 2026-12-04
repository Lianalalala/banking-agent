import { strict as assert } from "node:assert";
import { test } from "node:test";
import { budgetSummary, cashGap, createQuote, jpyToTwdMinor, previewPurchase } from "../src/domain/finance.ts";
import { initialTrip, initialWallet } from "../src/mocks/data.ts";
import { MockAIProvider } from "../src/server/ai/provider.ts";

test("Day 3 cash needs produce exactly ¥10,000 shortfall", () => {
  assert.equal(cashGap(initialTrip(), initialWallet()), 10_000);
  assert.equal(cashGap(initialTrip(), { ...initialWallet(), jpy: 12_000 }), 0);
  assert.equal(cashGap(initialTrip(), { ...initialWallet(), jpy: 20_000 }), 0);
});

test("past days do not inflate future cash needs", () => {
  const trip = initialTrip();
  trip.cashNeeds.push({ id: "past", day: 1, label: "past", jpy: 99_000, settledJpy: 0 });
  assert.equal(cashGap(trip, initialWallet()), 10_000);
});

test("quote A costs NT$2,230, quote B NT$2,250, A saves NT$20", () => {
  const a = createQuote("A", 10_000, 1);
  const b = createQuote("B", 10_000, 1);
  assert.equal(a.principalTwdMinor, 220_000);
  assert.equal(a.feeTwdMinor, 3_000);
  assert.equal(a.totalTwdMinor, 223_000);
  assert.equal(b.principalTwdMinor, 225_000);
  assert.equal(b.feeTwdMinor, 0);
  assert.equal(b.totalTwdMinor - a.totalTwdMinor, 2_000);
});

test("money arithmetic rounds half up to a TWD cent", () => {
  assert.equal(jpyToTwdMinor(1, 225), 23);
  assert.equal(jpyToTwdMinor(1, 224), 22);
  assert.equal(jpyToTwdMinor(100, 225), 2_250);
  assert.equal(jpyToTwdMinor(0, 220), 0);
});

test("invalid and unsafe financial inputs are rejected", () => {
  for (const amount of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => jpyToTwdMinor(amount, 220));
  }
  assert.throws(() => createQuote("A", 0, 1));
  assert.throws(() => jpyToTwdMinor(1, 0));
  assert.throws(() => previewPurchase(0, initialTrip(), initialWallet()));
});

test("emergency reserve is included in remaining budget and excluded from spendable", () => {
  assert.deepEqual(budgetSummary(initialTrip(), initialWallet()), {
    remainingTwdMinor: 2_000_000, spendableTwdMinor: 1_500_000, liquidTwdMinor: 1_456_000,
    availableFundsTwdMinor: 1_500_000, spendingLimitTwdMinor: 1_500_000,
  });
});

test("Money Lens previews cost and separate cash affordability without mutation", () => {
  const trip = initialTrip();
  const wallet = initialWallet();
  const before = structuredClone({ trip, wallet });
  const preview = previewPurchase(4800, trip, wallet);
  assert.equal(preview.twdMinor, 105_600);
  assert.equal(preview.spendableAfterTwdMinor, 1_394_400);
  assert.equal(preview.sharePercent, 7.04);
  assert.equal(preview.exceedsBudget, false);
  assert.equal(preview.enoughJpy, false);
  assert.equal(previewPurchase(100_000, trip, wallet).exceedsBudget, true);
  assert.deepEqual({ trip, wallet }, before);
});

test("zero spendable budget produces no invalid percentage", () => {
  const trip = initialTrip();
  trip.spentTwdMinor = trip.budgetTwdMinor - initialWallet().reserveTwdMinor;
  assert.equal(previewPurchase(100, trip, initialWallet()).sharePercent, null);
});

test("MockAIProvider identifies itself and compares total costs", () => {
  const provider = new MockAIProvider();
  const plan = provider.prepareFundingPlan(initialTrip(), initialWallet(), 1);
  assert.equal(plan.mode, "mock");
  assert.equal(plan.recommendedQuoteId, "A");
  assert.equal(plan.gapJpy, 10_000);
  assert.equal(provider.prepareFundingPlan(initialTrip(), { ...initialWallet(), jpy: 12_000 }, 1).quotes.length, 0);
});
