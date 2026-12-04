import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { budgetSummary, cashGap, comparePayments, createQuote, jpyToTwdMinor, paymentCost } from "../src/domain/finance.ts";
import { financialPassport } from "../src/domain/mission.ts";
import type { Action, DemoState } from "../src/domain/types.ts";
import { apply, BankingError, createState } from "../src/server/banking.ts";
import { applyCommand, openSession } from "../src/server/session.ts";

const send = (state: DemoState, action: Action) =>
  apply(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), ...action });
const profile = { country: "JP" as const, destination: "東京，日本", departureDate: "2026-12-09", returnDate: "2026-12-13", travelers: ["旅客 1"], budgetTwdMinor: 3_000_000 };
function missionState(overrides = {}) {
  const state = createState();
  send(state, { action: "receive-transaction" });
  return send(state, { action: "create-mission", profile: { ...profile, ...overrides } });
}
const authorizeA = (state: DemoState) => send(state, { action: "authorize", quoteId: "A", amountJpy: state.task!.gapJpy });
// A rejected command must leave the state exactly as it was.
function rejects(state: DemoState, input: unknown, status?: number) {
  const before = structuredClone(state);
  assert.throws(() => apply(structuredClone(state), input), (error: unknown) =>
    error instanceof BankingError && (status === undefined || error.status === status));
  assert.deepEqual(state, before);
}

test("integer money math: half-up cents, quote A NT$2,230 vs B NT$2,250, card fee and reward", () => {
  assert.equal(jpyToTwdMinor(1, 225), 23);
  assert.equal(jpyToTwdMinor(1, 224), 22);
  assert.equal(createQuote("A", 10_000).totalTwdMinor, 223_000);
  assert.equal(createQuote("B", 10_000).totalTwdMinor, 225_000);
  assert.deepEqual(paymentCost(4_800, "card"), { feeTwdMinor: 1_584, estimatedRewardTwdMinor: 1_056, chargedTwdMinor: 107_184, estimatedNetTwdMinor: 106_128 });
  assert.equal(paymentCost(4_800, "cash").chargedTwdMinor, 105_600);
});

test("a transaction notification never debits, and declining blocks every financial operation", () => {
  const state = createState();
  rejects(state, { runId: state.runId, version: 1, idempotencyKey: randomUUID(), action: "create-mission", profile });
  send(state, { action: "receive-transaction" });
  assert.equal(state.intent, "pending");
  assert.deepEqual(state.wallet, createState().wallet);
  send(state, { action: "decline-intent" });
  for (const action of [{ action: "authorize", quoteId: "A", amountJpy: 10_000 }, { action: "purchase", title: "x", amountJpy: 100, method: "cash", cashNeedId: null }])
    rejects(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), ...action });
});

test("mission counts the ticket once and prepares quotes without moving money", () => {
  const state = missionState();
  assert.equal(state.mission!.spentTwdMinor, 1_280_000);
  assert.equal(state.wallet.twdMinor, 1_956_000);
  assert.equal(state.task!.status, "awaiting_authorization");
  assert.equal(state.task!.gapJpy, 10_000);
  assert.equal(state.task!.recommendedQuoteId, "A");
  const pending = send(createState(), { action: "receive-transaction" }); // budget must cover ticket + reserve
  rejects(pending, { runId: pending.runId, version: 2, idempotencyKey: randomUUID(), action: "create-mission", profile: { ...profile, budgetTwdMinor: 1_779_900 } }, 400);
  rejects(pending, { runId: pending.runId, version: 2, idempotencyKey: randomUUID(), action: "create-mission", profile: { ...profile, returnDate: "2026-12-08" } }, 400);
});

test("authorizing A funds the FX account once; only the fee is an expense and the reserve is untouched", () => {
  const state = authorizeA(missionState());
  assert.deepEqual(state.wallet, { twdMinor: 1_733_000, jpy: 2_000, jpyAccount: 10_000, reserveTwdMinor: 500_000 });
  assert.equal(state.mission!.spentTwdMinor, 1_283_000);
  assert.equal(budgetSummary(state.mission!, state.wallet).remainingTwdMinor, 1_717_000);
  assert.equal(state.task!.status, "completed");
  // Replaying the same request returns the original result; a different payload on the same key is refused.
  const replay = state.operations.at(-1)!;
  assert.deepEqual(apply(structuredClone(state), replay), state);
  rejects(state, { ...replay, quoteId: "B" });
  rejects(state, { ...replay, idempotencyKey: randomUUID(), version: state.version });
});

test("rejecting, tampering, stale versions, expiry and insufficient funds leave balances unchanged", () => {
  const state = missionState();
  const command = { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "authorize", quoteId: "A", amountJpy: 10_000 };
  rejects(state, { ...command, amountJpy: 9_999 });
  rejects(state, { ...command, amountJpy: 10_000.5 }, 400);
  rejects(state, { ...command, quoteId: "C" }, 400);
  rejects(state, { ...command, version: state.version + 1 });
  rejects(state, { ...command, runId: randomUUID() });
  rejects({ ...state, task: { ...state.task!, expiresAt: new Date(0).toISOString() } }, command);
  rejects({ ...state, wallet: { ...state.wallet, twdMinor: 700_000 } }, command); // would need the reserve
  const before = structuredClone(state.wallet);
  send(state, { action: "reject" });
  assert.equal(state.task!.status, "rejected");
  assert.deepEqual(state.wallet, before);
  rejects(state, { ...command, version: state.version });
});

test("withdrawal moves account yen to cash without expense, bounded by balance and cash gap", () => {
  const state = authorizeA(missionState());
  rejects(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "withdraw-cash", amountJpy: 10_001 });
  send(state, { action: "withdraw-cash", amountJpy: 10_000 });
  assert.equal(state.wallet.jpy, 12_000);
  assert.equal(state.wallet.jpyAccount, 0);
  assert.equal(state.mission!.spentTwdMinor, 1_283_000);
  assert.equal(cashGap(state.mission!, state.wallet), 0);
});

test("purchases: planned cash settles the need, extra cash reopens the gap, card needs the security limit", () => {
  const state = authorizeA(missionState());
  send(state, { action: "withdraw-cash", amountJpy: 10_000 });
  send(state, { action: "purchase", title: "午餐", amountJpy: 1_200, method: "cash", cashNeedId: "day-1" });
  assert.equal(state.wallet.jpy, 10_800);
  assert.equal(state.task!.status, "monitoring");
  send(state, { action: "purchase", title: "小物", amountJpy: 4_800, method: "cash", cashNeedId: null });
  assert.equal(state.task!.gapJpy, 4_800);
  assert.equal(state.task!.recommendedQuoteId, "B"); // NT$1,080 beats NT$1,086 for a small amount
  const card = { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "purchase", title: "卡片", amountJpy: 4_800, method: "card", cashNeedId: null };
  rejects(state, card); // overseas card use is not enabled yet
  rejects(state, { ...card, cashNeedId: "day-1", amountJpy: 1_201 }); // exceeds what is left of that need
  send(state, { action: "configure-security", limitTwdMinor: 100_000 });
  assert.match(comparePayments(4_800, state.mission!, state.wallet, null).options[1].issue!, /限額/);
  send(state, { action: "configure-security", limitTwdMinor: 3_000_000 });
  const twdBefore = state.wallet.twdMinor, spentBefore = state.mission!.spentTwdMinor;
  send(state, { action: "purchase", title: "卡片", amountJpy: 4_800, method: "card", cashNeedId: null });
  assert.equal(state.wallet.twdMinor, twdBefore - 107_184); // the estimated reward is never posted
  assert.equal(state.mission!.spentTwdMinor, spentBefore + 107_184);
});

test("passport stamps come from recorded tasks: 0 → 100, and unsupported destinations stay explicit", () => {
  const state = missionState({ travelers: ["甲", "乙"], budgetTwdMinor: null });
  assert.equal(financialPassport(state).score, 0);
  assert.equal(state.task!.gapJpy, 2_400 * 5 * 2 - 2_000);
  send(state, { action: "review-budget" });
  authorizeA(state);
  rejects(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "review-protection", travelerInfo: [true], cardBenefits: true, medical: true, baggage: true });
  send(state, { action: "review-protection", travelerInfo: [true, false], cardBenefits: true, medical: true, baggage: true });
  assert.equal(financialPassport(state).tasks[2].status, "in_progress");
  send(state, { action: "review-protection", travelerInfo: [true, true], cardBenefits: true, medical: true, baggage: true });
  send(state, { action: "configure-security", limitTwdMinor: 3_000_000 });
  assert.equal(financialPassport(state).score, 100);
  const other = missionState({ country: "other", destination: "首爾" });
  assert.equal(other.task!.status, "monitoring");
  assert.equal(financialPassport(other).tasks[1].status, "pending");
  assert.equal(send(state, { action: "reset" }).mission, null);
});

test("sessions are isolated and failed commands never partially apply", () => {
  const a = openSession(), b = openSession();
  assert.notEqual(a.id, b.id);
  applyCommand(a.id, { runId: a.state.runId, version: 1, idempotencyKey: randomUUID(), action: "receive-transaction" });
  assert.equal(openSession(a.id).state.intent, "pending");
  assert.equal(openSession(b.id).state.intent, "idle");
  assert.throws(() => applyCommand(b.id, { runId: a.state.runId, version: 1, idempotencyKey: randomUUID(), action: "receive-transaction" }), BankingError);
  assert.throws(() => applyCommand("missing", {}), (error: unknown) => error instanceof BankingError && error.status === 401);
});
