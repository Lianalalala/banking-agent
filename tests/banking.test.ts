import { strict as assert } from "node:assert";
import { test } from "node:test";
import { budgetSummary, cashGap } from "../src/domain/finance.ts";
import type { AuthorizeCommand, DemoState } from "../src/domain/types.ts";
import { transitionTask } from "../src/server/agent/state-machine.ts";
import { BankingError, MockBankingService } from "../src/server/banking/mock-banking-service.ts";
import { DemoSessionStore } from "../src/server/session.ts";

const banking = new MockBankingService();
function authorization(state: DemoState, quoteId: "A" | "B" = "A"): AuthorizeCommand {
  return { action: "authorize", taskId: state.task.id, version: state.task.version,
    quoteId, amountJpy: 10_000, currency: "JPY", consent: true, idempotencyKey: state.task.id };
}

test("initial analysis prepares proposals without moving any money", () => {
  const state = banking.createState();
  assert.equal(state.task.status, "awaiting_authorization");
  assert.deepEqual(state.task.events.map(e => e.status), ["detecting", "comparing", "awaiting_authorization"]);
  assert.equal(state.wallet.twdMinor, 1_956_000);
  assert.equal(state.wallet.jpy, 2000);
  assert.equal(state.trip.spentTwdMinor, 1_000_000);
  assert.equal(state.receipt, null);
});

test("rejecting leaves all financial balances, budget and transactions unchanged", () => {
  const state = banking.createState();
  const before = structuredClone(state);
  banking.apply(state, { action: "reject", taskId: state.task.id, version: 1 });
  assert.equal(state.task.status, "rejected");
  assert.deepEqual(state.wallet, before.wallet);
  assert.deepEqual(state.trip, before.trip);
  assert.deepEqual(state.transactions, before.transactions);
  assert.equal(state.receipt, null);
  assert.throws(() => banking.apply(state, authorization(state)), BankingError);
});

test("A posts once: ¥12,000 wallet, NT$19,970 budget, only NT$30 expense", () => {
  const state = banking.createState();
  banking.apply(state, authorization(state));
  assert.equal(state.wallet.twdMinor, 1_733_000);
  assert.equal(state.wallet.jpy, 12_000);
  assert.equal(state.wallet.reserveTwdMinor, 500_000);
  assert.equal(state.trip.spentTwdMinor, 1_003_000);
  assert.equal(budgetSummary(state.trip, state.wallet).remainingTwdMinor, 1_997_000);
  assert.equal(cashGap(state.trip, state.wallet), 0);
  assert.equal(state.transactions.length, 5);
  assert.equal(state.receipt?.simulated, true);
  assert.equal(state.receipt?.totalTwdMinor, 223_000);
  assert.equal(state.task.status, "completed");
  assert.deepEqual(state.task.events.slice(-3).map(e => e.status), ["authorized", "executing", "completed"]);
});

test("B's principal is an asset conversion and never counted as travel expense", () => {
  const state = banking.createState();
  banking.apply(state, authorization(state, "B"));
  assert.equal(state.wallet.twdMinor, 1_731_000);
  assert.equal(state.wallet.jpy, 12_000);
  assert.equal(state.trip.spentTwdMinor, 1_000_000);
  assert.equal(budgetSummary(state.trip, state.wallet).remainingTwdMinor, 2_000_000);
});

test("identical retries return the original receipt without duplicate debit", () => {
  const state = banking.createState();
  const command = authorization(state);
  banking.apply(state, command);
  const posted = structuredClone(state);
  for (let i = 0; i < 5; i++) banking.apply(state, command);
  assert.deepEqual(state, posted);
  assert.throws(() => banking.apply(state, { ...command, quoteId: "B" }), BankingError);
  assert.deepEqual(state, posted);
});

test("tampered authorization fields fail without financial changes", () => {
  const overrides = [
    { quoteId: "C" }, { amountJpy: 1 }, { amountJpy: -10000 }, { amountJpy: 10000.5 },
    { amountJpy: "10000" }, { currency: "TWD" }, { consent: false }, { consent: "true" },
    { version: 2 }, { version: "1" }, { taskId: "another-task" }, { idempotencyKey: "other-key" },
  ];
  for (const override of overrides) {
    const state = banking.createState();
    const before = structuredClone(state);
    assert.throws(() => banking.apply(state, { ...authorization(state), ...override }), BankingError);
    assert.deepEqual(state, before);
  }
  for (const invalid of [null, [], "authorize", {}, { action: "withdraw" }]) {
    assert.throws(() => banking.apply(banking.createState(), invalid), BankingError);
  }
});

test("client-supplied rates and total costs cannot override trusted pricing", () => {
  const state = banking.createState();
  banking.apply(state, { ...authorization(state), rateMilli: 1, totalTwdMinor: 1, feeTwdMinor: 0 });
  assert.equal(state.receipt?.totalTwdMinor, 223_000);
  assert.equal(state.receipt?.feeTwdMinor, 3_000);
});

test("expired quote and changed cash needs are rejected", () => {
  const expired = banking.createState();
  expired.task.expiresAt = "2000-01-01T00:00:00.000Z";
  const before = structuredClone(expired);
  assert.throws(() => banking.apply(expired, authorization(expired)), /有效期/);
  assert.deepEqual(expired, before);
  const changed = banking.createState();
  changed.wallet.jpy += 1000;
  assert.throws(() => banking.apply(changed, authorization(changed)), /現金需求/);
});

test("insufficient liquid TWD or spendable budget cannot touch emergency funds", () => {
  const poorCash = banking.createState();
  poorCash.wallet.twdMinor = poorCash.wallet.reserveTwdMinor + 222_999;
  const before = structuredClone(poorCash);
  assert.throws(() => banking.apply(poorCash, authorization(poorCash)), /預備金/);
  assert.deepEqual(poorCash, before);
  const poorBudget = banking.createState();
  poorBudget.trip.spentTwdMinor = poorBudget.trip.budgetTwdMinor! - poorBudget.wallet.reserveTwdMinor - 2999;
  assert.throws(() => banking.apply(poorBudget, authorization(poorBudget)), /預備金/);
});

test("state machine prevents executing without authorization", () => {
  const state = banking.createState();
  assert.throws(() => transitionTask(state.task, "executing", "bypass", "bypass", new Date().toISOString()));
  assert.equal(state.task.status, "awaiting_authorization");
});

test("reset restores initial data, invalidates old proposals and receipts", () => {
  const state = banking.createState();
  const oldCommand = authorization(state);
  banking.apply(state, oldCommand);
  const reset = banking.apply(state, { action: "reset", runId: state.runId, version: state.version });
  assert.equal(reset.wallet.jpy, 2000);
  assert.equal(reset.wallet.twdMinor, 1_956_000);
  assert.equal(reset.trip.spentTwdMinor, 1_000_000);
  assert.equal(reset.transactions.length, 4);
  assert.equal(reset.receipt, null);
  assert.notEqual(reset.task.id, state.task.id);
  assert.throws(() => banking.apply(reset, oldCommand), BankingError);
  assert.throws(() => banking.apply(reset, { action: "reset", runId: state.runId, version: state.version }), BankingError);
});

test("session isolation, snapshot immutability and cross-session task rejection", () => {
  const store = new DemoSessionStore();
  const a = store.open();
  const b = store.open();
  assert.notEqual(a.id, b.id);
  assert.throws(() => store.apply(b.id, authorization(a.state)), BankingError);
  store.apply(a.id, authorization(a.state));
  assert.equal(store.read(a.id).wallet.jpy, 12_000);
  assert.equal(store.read(b.id).wallet.jpy, 2000);
  const snapshot = store.read(a.id);
  snapshot.wallet.jpy = 999_999;
  assert.equal(store.read(a.id).wallet.jpy, 12_000);
  assert.throws(() => store.read("unknown-session"), BankingError);
});

test("concurrent requests with same idempotency key produce a single posting", async () => {
  const store = new DemoSessionStore();
  const session = store.open();
  const command = authorization(session.state);
  const responses = await Promise.all(Array.from({ length: 10 }, () => Promise.resolve().then(() => store.apply(session.id, command))));
  assert.equal(new Set(responses.map(result => result.receipt?.id)).size, 1);
  assert.equal(store.read(session.id).transactions.length, 5);
  assert.equal(store.read(session.id).wallet.twdMinor, 1_733_000);
});
