import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { MockBankingService } from "../src/server/banking/mock-banking-service.ts";
import { DemoSessionStore } from "../src/server/session.ts";
import { financialPassport, protectionChecklist, validMissionProfile } from "../src/domain/mission.ts";
import { budgetSummary, cashGap, fundingGap } from "../src/domain/finance.ts";
import { comparePayments } from "../src/domain/payments.ts";
import type { DemoState } from "../src/domain/types.ts";
import type { MissionProfile } from "../src/domain/mission-types.ts";

const banking = new MockBankingService();
const profile: MissionProfile = { country: "JP", destination: "東京，日本", departureDate: "2026-12-09", returnDate: "2026-12-13", travelers: ["旅客 1"], budgetTwdMinor: 3_000_000 };
const base = (s: DemoState) => ({ runId: s.runId, version: s.version, idempotencyKey: randomUUID(), consent: true });
const financial = (s: DemoState) => structuredClone({ wallet: s.wallet, trip: s.trip, transactions: s.transactions, receipt: s.receipt });
function collecting() {
  const s = banking.createState();
  banking.apply(s, { ...base(s), action: "receive-transaction" });
  banking.apply(s, { ...base(s), action: "respond-travel-intent", eventId: s.bankingJourney.transaction!.id, accepted: true });
  return s;
}
function mission(p = profile) {
  const s = collecting();
  banking.apply(s, { ...base(s), action: "create-mission", eventId: s.bankingJourney.transaction!.id, profile: p });
  return s;
}
const authorize = (s: DemoState) => ({ action: "authorize", taskId: s.task.id, version: s.task.version, quoteId: "A", amountJpy: s.task.gapJpy,
  currency: "JPY", delivery: "jpy-account", consent: true, idempotencyKey: s.task.id });

test("transaction notification detects possible travel without inferring mission or debiting money", () => {
  const s = banking.createState(); const before = financial(s);
  const command = { ...base(s), action: "receive-transaction" };
  banking.apply(s, command); banking.apply(s, command);
  assert.deepEqual(financial(s), before);
  assert.equal(s.bankingJourney.transaction?.amountMinor, 1_280_000);
  assert.equal(s.bankingJourney.transaction?.merchant, "Japan Airlines");
  assert.equal(s.bankingJourney.intent, "needs_confirmation");
  assert.equal(s.bankingJourney.assessment?.mode, "mock");
  assert.equal(s.bankingJourney.mission, null);
  assert.equal(financialPassport(s).score, 0);
});

test("declining intent creates no mission and blocks travel financial writes", () => {
  const s = banking.createState(); const before = financial(s);
  const oldTask = { ...authorize(s), delivery: "physical-cash" };
  banking.apply(s, { ...base(s), action: "receive-transaction" });
  const command = { ...base(s), action: "respond-travel-intent", eventId: s.bankingJourney.transaction!.id, accepted: false };
  banking.apply(s, command); banking.apply(s, command);
  assert.equal(s.bankingJourney.intent, "declined"); assert.equal(s.bankingJourney.mission, null);
  assert.throws(() => banking.apply(s, oldTask));
  assert.throws(() => banking.apply(s, { ...base(s), action: "create-mission", eventId: s.bankingJourney.transaction!.id, profile }));
  assert.deepEqual(financial(s), before);
});

test("confirmed editable mission assigns ticket spend once without double debit, keeping old ledger", () => {
  const s = collecting(); const wallet = structuredClone(s.wallet);
  const command = { ...base(s), action: "create-mission", eventId: s.bankingJourney.transaction!.id,
    profile: { ...profile, destination: "大阪，日本", travelers: ["A", "B"], returnDate: "2026-12-11" } };
  banking.apply(s, command); banking.apply(s, command);
  assert.deepEqual(s.wallet, wallet);
  assert.equal(s.trip.destination, "大阪，日本"); assert.equal(s.trip.totalDays, 3);
  assert.equal(s.trip.spentTwdMinor, 1_280_000); assert.equal(s.transactions.length, 5);
  assert.equal(s.task.gapJpy, 12_400); // 2,400 × 3 × 2 − 2,000 cash
  assert.equal(financialPassport(s).score, 0);
});

test("P0 complete FX flow separates account, cash, budget, reserve and passport", () => {
  const s = mission(); const initial = structuredClone(s.wallet);
  const m = s.bankingJourney.mission!;
  banking.apply(s, { ...base(s), action: "review-mission-budget", missionId: m.id, missionVersion: m.version,
    budgetTwdMinor: s.trip.budgetTwdMinor, reserveTwdMinor: s.wallet.reserveTwdMinor });
  assert.equal(financialPassport(s).score, 25);
  assert.deepEqual(s.task.quotes.map(q => q.totalTwdMinor), [223_000, 225_000]);
  const command = authorize(s);
  banking.apply(s, command); banking.apply(s, command);
  assert.equal(s.wallet.twdMinor, initial.twdMinor - 223_000);
  assert.equal(s.wallet.jpyAccount, 10_000); assert.equal(s.wallet.jpy, 2_000);
  assert.equal(s.wallet.reserveTwdMinor, 500_000);
  assert.equal(s.trip.spentTwdMinor, 1_283_000);
  assert.equal(budgetSummary(s.trip, s.wallet).remainingTwdMinor, 1_717_000);
  assert.equal(cashGap(s.trip, s.wallet), 10_000); assert.equal(fundingGap(s.trip, s.wallet), 0);
  assert.equal(financialPassport(s).score, 50);
  assert.equal(s.receipt?.delivery, "jpy-account");
  assert.equal(s.transactions.filter(t => t.kind === "exchange").length, 1);
  assert.equal(comparePayments(5_000, s.trip, s.wallet, "extra", null).options.find(o => o.method === "cash")?.enoughFunds, false);
});

test("refusing FX retains all balances and leaves Exchange incomplete", () => {
  const s = mission(); const before = financial(s);
  banking.apply(s, { action: "reject", taskId: s.task.id, version: s.task.version });
  assert.deepEqual(financial(s), before);
  assert.notEqual(financialPassport(s).tasks.find(t => t.id === "Exchange")?.status, "completed");
});

test("FX delivery, currency and amount tampering cannot turn account funding into cash", () => {
  for (const patch of [{ delivery: "physical-cash" }, { delivery: undefined }, { currency: "USD" }, { amountJpy: 9999 }, { consent: false }, { quoteId: "C" }]) {
    const s = mission(); const before = structuredClone(s);
    assert.throws(() => banking.apply(s, { ...authorize(s), ...patch }));
    assert.deepEqual(s, before);
  }
});

test("mock withdrawal is separately authorized, idempotent and never counts as spend", () => {
  const s = mission(); banking.apply(s, authorize(s));
  const spent = s.trip.spentTwdMinor; const twd = s.wallet.twdMinor; const m = s.bankingJourney.mission!;
  const command = { ...base(s), action: "withdraw-jpy-cash", missionId: m.id, missionVersion: m.version,
    currency: "JPY", amountJpy: 10_000, feeTwdMinor: 0 };
  assert.throws(() => banking.apply(s, { ...command, amountJpy: 10_001 }));
  assert.throws(() => banking.apply(s, { ...command, feeTwdMinor: 1 }));
  banking.apply(s, command); banking.apply(s, command);
  assert.equal(s.wallet.jpy, 12_000); assert.equal(s.wallet.jpyAccount, 0);
  assert.equal(s.trip.spentTwdMinor, spent); assert.equal(s.wallet.twdMinor, twd);
  assert.equal(s.transactions.filter(t => t.kind === "cash-transfer").length, 1);
  assert.equal(s.task.status, "monitoring");
});

test("target rate alert never executes FX and invalidates an old quote on mock tick", () => {
  const s = mission(); const before = financial(s);
  banking.apply(s, { ...base(s), action: "set-fx-target", targetRateMilli: 218 });
  const old = authorize(s);
  assert.equal(s.bankingJourney.targetReached, false);
  banking.apply(s, { ...base(s), action: "simulate-fx-tick" });
  assert.equal(s.bankingJourney.targetReached, true); assert.equal(s.task.quotes[0].rateMilli, 218);
  assert.equal(s.task.quotes[0].totalTwdMinor, 221_000);
  assert.deepEqual(financial(s), before); assert.throws(() => banking.apply(s, old));
  banking.apply(s, authorize(s)); assert.equal(s.receipt?.totalTwdMinor, 221_000);
});

test("unsupported destinations and absent budgets stay explicit instead of fabricating JPY sufficiency", () => {
  const s = mission({ ...profile, country: "other", destination: "巴黎", budgetTwdMinor: null });
  assert.equal(s.trip.budgetTwdMinor, null); assert.equal(s.trip.fxSupported, false);
  assert.equal(s.task.quotes.length, 0);
  assert.equal(financialPassport(s).tasks.find(t => t.id === "Exchange")?.status, "pending");
});

test("mission inputs, versions, authorization, replay payload and insufficient budgets are validated atomically", () => {
  for (const p of [{ ...profile, travelers: [] }, { ...profile, departureDate: "2026-02-30" }, { ...profile, returnDate: "2027-01-30" },
    { ...profile, destination: "" }, { ...profile, budgetTwdMinor: 100 }]) {
    const s = collecting(); const before = structuredClone(s);
    assert.throws(() => banking.apply(s, { ...base(s), action: "create-mission", eventId: s.bankingJourney.transaction!.id, profile: p }));
    assert.deepEqual(s, before);
  }
  assert.equal(validMissionProfile(profile), true);
  const s = mission(); const before = structuredClone(s);
  assert.throws(() => banking.apply(s, { ...base(s), action: "set-fx-target", targetRateMilli: 218, consent: false }));
  assert.deepEqual(s, before);
  const command = { ...base(s), action: "set-fx-target", targetRateMilli: 218 };
  banking.apply(s, command);
  assert.throws(() => banking.apply(s, { ...command, targetRateMilli: 219 }));
});

test("sessions isolate missions, concurrent retries post once, reset invalidates old commands", async () => {
  const store = new DemoSessionStore(); const a = store.open(); const b = store.open();
  const command = { ...base(a.state), action: "receive-transaction" };
  await Promise.all(Array.from({ length: 8 }, () => Promise.resolve().then(() => store.apply(a.id, command))));
  const s = store.read(a.id);
  assert.equal(s.bankingJourney.operations.length, 1); assert.equal(store.read(b.id).bankingJourney.transaction, null);
  assert.throws(() => store.apply(b.id, command));
  const reset = store.apply(a.id, { action: "reset", runId: s.runId, version: s.version });
  assert.equal(reset.bankingJourney.intent, "idle"); assert.equal(reset.bankingJourney.mission, null);
  assert.equal(reset.wallet.jpyAccount, 0); assert.throws(() => store.apply(a.id, command));
});

test("protection records information gaps without claiming uninsured or policy coverage", () => {
  const s = mission({ ...profile, travelers: ["A", "B"] }); const m = s.bankingJourney.mission!;
  assert.equal(protectionChecklist(m).length, 5);
  assert.ok(protectionChecklist(m)[0].includes("投保狀態未知"));
  const before = financial(s);
  const partial = { ...base(s), action: "review-protection", missionId: m.id, missionVersion: m.version,
    travelerInfo: [true, false], cardBenefitsReviewed: true, medicalReviewed: false, baggageReviewed: false };
  banking.apply(s, partial); banking.apply(s, partial);
  assert.equal(protectionChecklist(m).length, 3);
  assert.equal(financialPassport(s).tasks.find(t => t.id === "Protection")?.status, "in_progress");
  const complete = { ...partial, ...base(s), travelerInfo: [true, true], medicalReviewed: true, baggageReviewed: true };
  banking.apply(s, complete);
  assert.equal(financialPassport(s).tasks.find(t => t.id === "Protection")?.status, "completed");
  assert.equal(protectionChecklist(m).length, 0); assert.deepEqual(financial(s), before);
  assert.throws(() => banking.apply(s, { ...complete, ...base(s), travelerInfo: [true] }));
});

test("security requires concrete consent and versions, retries once, and enforces mock card limit", () => {
  const s = mission(); const m = s.bankingJourney.mission!;
  const buy = () => ({ ...base(s), action: "purchase", title: "模擬商店", amountJpy: 1000,
    currency: "JPY", method: "card", allocation: "extra", cashNeedId: null });
  const before = financial(s);
  assert.throws(() => banking.apply(s, buy()));
  const settings = { ...base(s), action: "configure-security", missionId: m.id, missionVersion: m.version,
    securityVersion: m.security.version, overseasEnabled: true, limitTwdMinor: 100_000 };
  for (const patch of [{ consent: false }, { securityVersion: 0 }, { missionVersion: 0 }, { overseasEnabled: false }, { limitTwdMinor: 0 }, { limitTwdMinor: 100_001.5 }]) {
    assert.throws(() => banking.apply(s, { ...settings, ...patch }));
    assert.deepEqual(financial(s), before);
  }
  banking.apply(s, settings); banking.apply(s, settings);
  assert.equal(m.security.version, 2); assert.equal(m.security.limitTwdMinor, 100_000);
  assert.equal(financialPassport(s).tasks.find(t => t.id === "Security")?.status, "completed");
  assert.deepEqual(s.wallet, before.wallet);
  assert.throws(() => banking.apply(s, { ...settings, ...base(s), securityVersion: 1 }));
  assert.throws(() => banking.apply(s, { ...buy(), amountJpy: 5000 }));
  banking.apply(s, buy());
  assert.equal(s.wallet.twdMinor, before.wallet.twdMinor - 22_330);
  assert.equal(s.wallet.jpyAccount, 0); assert.equal(s.wallet.jpy, 2000);
});

test("all four passport stamps require real task records, and reset clears settings and stamps", () => {
  const s = mission(); const m = s.bankingJourney.mission!;
  banking.apply(s, { ...base(s), action: "review-mission-budget", missionId: m.id, missionVersion: m.version,
    budgetTwdMinor: s.trip.budgetTwdMinor, reserveTwdMinor: s.wallet.reserveTwdMinor });
  banking.apply(s, authorize(s));
  banking.apply(s, { ...base(s), action: "review-protection", missionId: m.id, missionVersion: m.version,
    travelerInfo: [true], cardBenefitsReviewed: true, medicalReviewed: true, baggageReviewed: true });
  banking.apply(s, { ...base(s), action: "configure-security", missionId: m.id, missionVersion: m.version,
    securityVersion: m.security.version, overseasEnabled: true, limitTwdMinor: 3_000_000 });
  assert.equal(financialPassport(s).score, 100);
  assert.ok(financialPassport(s).tasks.every(t => t.status === "completed"));
  const reset = banking.apply(s, { action: "reset", runId: s.runId, version: s.version });
  assert.equal(financialPassport(reset).score, 0); assert.equal(reset.trip.cardSecurity, undefined);
});

test("spontaneous activity estimates retain the confirmed party count", () => {
  const s = mission({ ...profile, travelers: ["A", "B"] });
  banking.apply(s, { ...base(s), action: "configure-day", planningMode: "spontaneous", budgetTwdMinor: null,
    preferences: { origin: "shinjuku", duration: "full-day", activity: "day-trip" } });
  assert.equal(s.trip.travelersCount, 2);
  assert.equal(s.trip.dayPlan?.estimate.costHighJpy, 14_000);
  assert.equal(s.trip.dayPlan?.estimate.cashHighJpy, 8_000);
  assert.equal(s.task.gapJpy, 6_000);
  assert.equal(s.trip.spentTwdMinor, 1_280_000);
});
