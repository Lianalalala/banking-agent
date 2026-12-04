import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { test } from "node:test";
import { budgetComfort, budgetSummary, cashGap, cashOutFeeTwdMinor, cheaperRoute, COMFORT_BANDS, comparePayments, createQuote, dailyAllowance, fxToTwdMinor, paymentCost } from "../src/domain/finance.ts";
import { DESTINATIONS, marketOf, SNAPSHOT } from "../src/domain/destinations.ts";
import { financialPassport, insuranceAwareness } from "../src/domain/mission.ts";
import { DAILY_CASH_JPY, DAILY_SPEND_JPY, DEFAULT_NIGHTS, premiumTwdMinor } from "../src/domain/sources.ts";
import type { Action, Board, DemoState, Market } from "../src/domain/types.ts";
import { apply, BankingError, createState as createStateAt, syncMarket } from "../src/server/banking.ts";
import { fetchBoard, parseBoard, parseReference } from "../src/server/rates.ts";
import { applyCommand, openSession } from "../src/server/session.ts";

// Fixed rates keep the arithmetic readable: spot selling 0.220, cash selling 0.225.
// Won is sold as notes only: no spot rate, so no online purchase.
const M: Market = { currency: "JPY", spotSellE5: 22_000, cashSellE5: 22_500, online: true, source: "snapshot", asOf: "2026-12-04" };
const board = (spotSellE5 = 22_000, cashSellE5 = 22_500, asOf = "2026-12-04"): Board => ({ source: "snapshot", asOf,
  rates: { JPY: { spotSellE5, cashSellE5, online: true }, KRW: { spotSellE5: 2_700, cashSellE5: 2_700, online: false } } });
const B = board();
const createState = () => createStateAt(B);
const send = (state: DemoState, action: Action) =>
  apply(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), ...action }, B);
const profile = { country: "JP" as const, destination: "東京，日本", departureDate: "2026-12-09", returnDate: "2026-12-13", travelers: ["旅客 1"], budgetTwdMinor: 3_000_000, dailyCash: 4_100 };
function missionState(overrides = {}) {
  return send(createState(), { action: "create-mission", profile: { ...profile, ...overrides } });
}
const authorizeA = (state: DemoState) => send(state, { action: "authorize", quoteId: "A", amountFx: state.task!.gapFx });
// A rejected command must leave the state exactly as it was.
function rejects(state: DemoState, input: unknown, status?: number) {
  const before = structuredClone(state);
  assert.throws(() => apply(structuredClone(state), input, B), (error: unknown) =>
    error instanceof BankingError && (status === undefined || error.status === status));
  assert.deepEqual(state, before);
}

test("integer money math: half-up cents, the two exchange routes, card fee and reward", () => {
  assert.equal(fxToTwdMinor(1, 22_500), 23);
  assert.equal(fxToTwdMinor(1, 22_400), 22);
  assert.equal(fxToTwdMinor(10_000, 20_710), 207_100);
  // A: online purchase at the spot rate, then the cash-minus-spot spread (at least NT$100) to take notes out.
  assert.deepEqual(createQuote("A", 10_000, M), { id: "A", basis: "線上結購 · 即期匯率", delivery: "account", rateE5: 22_000, amountFx: 10_000,
    principalTwdMinor: 220_000, cashOutFeeTwdMinor: 10_000, totalTwdMinor: 230_000 });
  // B: notes straight from the FX ATM at the cash rate, no fee.
  assert.deepEqual(createQuote("B", 10_000, M), { id: "B", basis: "外幣 ATM · 現鈔匯率", delivery: "cash", rateE5: 22_500, amountFx: 10_000,
    principalTwdMinor: 225_000, cashOutFeeTwdMinor: 0, totalTwdMinor: 225_000 });
  // The minimum fee makes B cheaper for small amounts; above it the two routes cost the same.
  assert.deepEqual([cashOutFeeTwdMinor(18_500, M), cashOutFeeTwdMinor(100_000, M)], [10_000, 50_000]);
  const [a, b] = [createQuote("A", 100_000, M), createQuote("B", 100_000, M)];
  assert.equal(a.totalTwdMinor, b.totalTwdMinor);
  // A tie goes to B (one step fewer); A is recommended only when it saves at least NT$1.
  assert.deepEqual([cheaperRoute(a, b), cheaperRoute({ ...a, totalTwdMinor: b.totalTwdMinor - 99 }, b), cheaperRoute({ ...a, totalTwdMinor: b.totalTwdMinor - 100 }, b)], ["B", "B", "A"]);
  assert.deepEqual(paymentCost(4_800, "card", 22_000), { feeTwdMinor: 1_584, estimatedRewardTwdMinor: 2_112, chargedTwdMinor: 107_184, estimatedNetTwdMinor: 105_072 });
  assert.equal(paymentCost(4_800, "cash", 22_000).chargedTwdMinor, 105_600);
});

test("the demo opens on the detected ticket without debiting; nothing financial runs before the trip is confirmed, and only once", () => {
  const state = createState();
  assert.deepEqual([state.ticket.merchant, state.ticket.amountMinor, state.mission], ["Japan Airlines", 1_280_000, null]);
  assert.deepEqual(state.wallet, { twdMinor: 5_956_000, currency: "JPY", cash: 2_000, fxAccount: 0, reserveTwdMinor: 500_000 });
  for (const action of [{ action: "authorize", quoteId: "A", amountFx: 10_000 }, { action: "purchase", title: "x", amountFx: 100, method: "cash", cashNeedId: null }])
    rejects(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), ...action });
  send(state, { action: "create-mission", profile });
  rejects(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "create-mission", profile });
  assert.equal(send(state, { action: "reset" }).mission, null);
});

test("sample card records can be removed one by one or all at once, and never touch balances or the trip", () => {
  const state = missionState();
  const samples = () => state.transactions.filter(item => item.kind === "sample");
  const before = structuredClone([state.wallet, state.mission]);
  assert.equal(samples().length, 3);
  assert.ok(insuranceAwareness(state).cardTicket); // samples are not mistaken for the ticket
  send(state, { action: "remove-sample", id: samples()[0].id });
  assert.equal(samples().length, 2);
  rejects(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "remove-sample", id: state.transactions.find(item => item.kind === "expense")!.id });
  send(state, { action: "remove-sample", id: null });
  assert.equal(samples().length, 0);
  assert.equal(state.transactions.length, 1); // the ticket stays
  assert.deepEqual([state.wallet, state.mission], before);
  rejects(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "remove-sample", id: null });
});

test("mission counts the ticket once and prepares quotes without moving money", () => {
  const state = missionState();
  assert.equal(state.mission!.spentTwdMinor, 1_280_000);
  assert.equal(state.wallet.twdMinor, 5_956_000);
  assert.equal(state.task!.status, "awaiting_authorization");
  assert.equal(state.task!.gapFx, DAILY_CASH_JPY * 5 - 2_000); // 5 days, one traveller, ¥2,000 already in hand
  assert.deepEqual(state.task!.quotes.map(quote => quote.totalTwdMinor), [417_000, 416_250]);
  assert.equal(state.task!.recommendedQuoteId, "B");
  const pending = createState(); // budget must cover ticket + reserve
  rejects(pending, { runId: pending.runId, version: 1, idempotencyKey: randomUUID(), action: "create-mission", profile: { ...profile, budgetTwdMinor: 1_779_900 } }, 400);
  rejects(pending, { runId: pending.runId, version: 1, idempotencyKey: randomUUID(), action: "create-mission", profile: { ...profile, returnDate: "2026-12-08" } }, 400);
});

test("authorizing A funds the FX account once; the exchange is not an expense and the reserve is untouched", () => {
  const state = authorizeA(missionState());
  assert.deepEqual(state.wallet, { twdMinor: 5_549_000, currency: "JPY", cash: 2_000, fxAccount: 18_500, reserveTwdMinor: 500_000 });
  assert.equal(state.mission!.spentTwdMinor, 1_280_000);
  assert.equal(budgetSummary(state.mission!, state.wallet, M.spotSellE5).remainingTwdMinor, 1_720_000);
  // B hands the notes out directly: nothing in the FX account, nothing left to withdraw.
  const cash = send(missionState(), { action: "authorize", quoteId: "B", amountFx: 18_500 });
  assert.deepEqual(cash.wallet, { twdMinor: 5_539_750, currency: "JPY", cash: 20_500, fxAccount: 0, reserveTwdMinor: 500_000 });
  assert.equal(cash.mission!.spentTwdMinor, 1_280_000);
  assert.equal(cashGap(cash.mission!, cash.wallet), 0);
  assert.equal(state.task!.status, "completed");
  // Replaying the same request returns the original result; a different payload on the same key is refused.
  const replay = state.operations.at(-1)!;
  assert.deepEqual(apply(structuredClone(state), replay, B), state);
  rejects(state, { ...replay, quoteId: "B" });
  rejects(state, { ...replay, idempotencyKey: randomUUID(), version: state.version });
});

test("rejecting, tampering, stale versions, expiry and insufficient funds leave balances unchanged", () => {
  const state = missionState();
  const command = { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "authorize", quoteId: "A", amountFx: 18_500 };
  rejects(state, { ...command, amountFx: 18_499 });
  rejects(state, { ...command, amountFx: 18_500.5 }, 400);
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

test("withdrawal moves account yen to cash and charges the spread, bounded by balance and cash gap", () => {
  const state = authorizeA(missionState());
  const withdraw = { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "withdraw-cash", amountFx: 18_500, feeTwdMinor: 10_000 };
  rejects(state, { ...withdraw, amountFx: 18_501 });
  rejects(state, { ...withdraw, feeTwdMinor: 0 }); // the fee the traveller saw must be the server's fee
  apply(state, withdraw, B);
  assert.equal(state.wallet.cash, 20_500);
  assert.equal(state.wallet.fxAccount, 0);
  assert.equal(state.wallet.twdMinor, 5_539_000);
  assert.equal(state.mission!.spentTwdMinor, 1_290_000); // ticket + the NT$100 spread
  assert.equal(cashGap(state.mission!, state.wallet), 0);
});

test("purchases: planned cash settles the need, extra cash reopens the gap, card needs the security limit", () => {
  const state = authorizeA(missionState());
  send(state, { action: "withdraw-cash", amountFx: 18_500, feeTwdMinor: 10_000 });
  send(state, { action: "purchase", title: "午餐", amountFx: 1_200, method: "cash", cashNeedId: "day-1" });
  assert.equal(state.wallet.cash, 19_300);
  assert.equal(state.task!.status, "monitoring");
  send(state, { action: "purchase", title: "小物", amountFx: 4_800, method: "cash", cashNeedId: null });
  assert.equal(state.task!.gapFx, 4_800);
  assert.equal(state.task!.recommendedQuoteId, "B"); // NT$1,080 in notes beats NT$1,056 + the NT$100 minimum spread
  const card = { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "purchase", title: "卡片", amountFx: 4_800, method: "card", cashNeedId: null };
  rejects(state, card); // overseas card use is not enabled yet
  rejects(state, { ...card, cashNeedId: "day-1", amountFx: DAILY_CASH_JPY - 1_200 + 1 }); // exceeds what is left of that need
  send(state, { action: "configure-security", limitTwdMinor: 100_000 });
  assert.match(comparePayments(4_800, state.mission!, state.wallet, null, M.spotSellE5).options[1].issue!, /限額/);
  send(state, { action: "configure-security", limitTwdMinor: 3_000_000 });
  const twdBefore = state.wallet.twdMinor, spentBefore = state.mission!.spentTwdMinor;
  send(state, { action: "purchase", title: "卡片", amountFx: 4_800, method: "card", cashNeedId: null });
  assert.equal(state.wallet.twdMinor, twdBefore - 107_184); // the estimated reward is never posted
  assert.equal(state.mission!.spentTwdMinor, spentBefore + 107_184);
});

test("passport stamps come from recorded tasks: 0 → 100, and unsupported destinations stay explicit", () => {
  const state = missionState({ travelers: ["甲", "乙"], budgetTwdMinor: null });
  assert.deepEqual(financialPassport(state).tasks.map(task => task.status), ["completed", "needs_confirmation", "needs_confirmation", "needs_confirmation"]);
  assert.equal(state.task!.gapFx, DAILY_CASH_JPY * 5 * 2 - 2_000);
  authorizeA(state);
  send(state, { action: "confirm-travelers", cardTier: "standard", travelers: [{ relation: "self", ticketOnCard: true }, { relation: "spouse", ticketOnCard: true }] });
  assert.equal(financialPassport(state).tasks[2].detail, "2 位旅客有缺口");
  send(state, { action: "fill-insurance", travelers: [0, 1], premiumTwdMinor: 155_400 });
  send(state, { action: "configure-security", limitTwdMinor: 3_000_000 });
  assert.equal(financialPassport(state).score, 100);
  const other = missionState({ country: "KR", destination: "首爾，韓國", dailyCash: null }); // no cash plan set
  assert.equal(other.task!.status, "monitoring");
  assert.equal(financialPassport(other).tasks[1].status, "pending");
  const tight = missionState({ travelers: ["甲", "乙", "丙", "丁"], budgetTwdMinor: 1_800_000 }); // budget cannot cover the estimated needs
  assert.equal(financialPassport(tight).tasks[0].status, "needs_confirmation");
  assert.equal(send(state, { action: "reset" }).mission, null);
});

test("another destination runs in its own currency: Korea is notes only, Cambodia prepares US dollars", () => {
  const state = missionState({ country: "KR", destination: "首爾，韓國", dailyCash: 60_000 });
  assert.deepEqual([state.mission!.currency, state.market.currency, state.market.online], ["KRW", "KRW", false]);
  // Yen left from an earlier trip is no use in Korea.
  assert.deepEqual(state.wallet, { twdMinor: 5_956_000, currency: "KRW", cash: 0, fxAccount: 0, reserveTwdMinor: 500_000 });
  assert.equal(state.task!.gapFx, 300_000); // ₩60,000 × 5 days
  assert.deepEqual(state.task!.quotes.map(quote => [quote.id, quote.basis, quote.totalTwdMinor]), [["B", "臨櫃買現鈔 · 現鈔匯率", 810_000]]);
  assert.equal(state.task!.recommendedQuoteId, "B");
  rejects(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "authorize", quoteId: "A", amountFx: 300_000 });
  send(state, { action: "authorize", quoteId: "B", amountFx: 300_000 });
  assert.deepEqual([state.wallet.cash, state.wallet.twdMinor, cashGap(state.mission!, state.wallet)], [300_000, 5_146_000, 0]);
  // A yen move on the board does not disturb a won trip.
  const version = state.version;
  syncMarket(state, board(20_000, 20_500));
  assert.equal(state.version, version);
  assert.deepEqual([DESTINATIONS.KH.currency, DESTINATIONS.BN.currency, Object.keys(DESTINATIONS).length], ["USD", "SGD", 13]);
  const usd = missionState({ country: "KH", destination: "暹粒，柬埔寨", dailyCash: 30 });
  assert.equal(usd.market.source, "snapshot"); // not on the test board
  assert.deepEqual(usd.task!.quotes.map(quote => quote.basis), ["線上結購 · 即期匯率", "外幣 ATM · 現鈔匯率"]);
});

test("insurance awareness reads the Wallet: card cover for the cardholder's family only, gaps closed by a recorded decision", () => {
  const state = missionState({ travelers: ["我", "太太", "兒子", "媽媽"], budgetTwdMinor: null });
  const statuses = () => insuranceAwareness(state).rows.map(row => row.status);
  assert.ok(insuranceAwareness(state).cardTicket); // the airline ticket was seen on the bank's card
  assert.deepEqual(statuses(), ["unknown", "unknown", "unknown", "unknown"]);
  rejects(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "fill-insurance", travelers: [0], premiumTwdMinor: 77_700 });
  rejects(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "confirm-travelers", cardTier: "standard", travelers: [{ relation: "self", ticketOnCard: true }] }, 400);
  const travelers = [{ relation: "self" as const, ticketOnCard: true }, { relation: "spouse" as const, ticketOnCard: true },
    { relation: "child" as const, ticketOnCard: false }, { relation: "parent" as const, ticketOnCard: true }];
  // A top-tier card adds whole-trip accident cover, but no overseas medical: still a gap for everyone.
  send(state, { action: "confirm-travelers", cardTier: "premium", travelers });
  assert.deepEqual(statuses(), ["card-trip", "card-trip", "none", "none"]);
  assert.equal(insuranceAwareness(state).open.length, 4);
  send(state, { action: "confirm-travelers", cardTier: "standard", travelers });
  // The child's ticket was not on the card and parents are outside the card's cover: both have nothing.
  assert.deepEqual(statuses(), ["card-only", "card-only", "none", "none"]);
  const before = structuredClone(state.wallet);
  send(state, { action: "resolve-insurance", traveler: 1, how: "external" });
  send(state, { action: "resolve-insurance", traveler: 0, how: "waived" });
  assert.deepEqual(state.wallet, before); // a declaration or a waiver moves no money
  assert.deepEqual(statuses(), ["waived", "external", "none", "none"]);
  const fill = { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "fill-insurance", travelers: [2, 3], premiumTwdMinor: 155_400 };
  rejects(state, { ...fill, premiumTwdMinor: 100 }); // not the server's price
  rejects(state, { ...fill, travelers: [0, 2, 3], premiumTwdMinor: 233_100 }); // not the server's list of people
  rejects({ ...state, wallet: { ...state.wallet, twdMinor: 600_000 } }, fill); // would need the reserve
  apply(state, fill, B);
  assert.equal(state.wallet.twdMinor, before.twdMinor - 155_400); // 2 people × NT$777 for 5 days
  assert.equal(state.mission!.spentTwdMinor, 1_280_000 + 155_400);
  assert.deepEqual(statuses(), ["waived", "external", "hnic", "hnic"]);
  assert.equal(financialPassport(state).tasks[2].status, "completed");
  rejects(state, { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "resolve-insurance", traveler: 2, how: "waived" });
  assert.equal(premiumTwdMinor(7), 108_800);
});

test("sessions are isolated and failed commands never partially apply", () => {
  const a = openSession(undefined, B), b = openSession(undefined, B);
  assert.notEqual(a.id, b.id);
  applyCommand(a.id, { runId: a.state.runId, version: 1, idempotencyKey: randomUUID(), action: "remove-sample", id: null }, B);
  assert.equal(openSession(a.id, B).state.transactions.length, 0);
  assert.equal(openSession(b.id, B).state.transactions.length, 3);
  assert.throws(() => applyCommand(b.id, { runId: a.state.runId, version: 1, idempotencyKey: randomUUID(), action: "remove-sample", id: null }, B), BankingError);
  assert.throws(() => applyCommand("missing", {}, B), (error: unknown) => error instanceof BankingError && error.status === 401);
});

test("a rate change or an expired quote re-prices the pending task and voids what was confirmed before", () => {
  const state = missionState();
  const stale = { runId: state.runId, version: state.version, idempotencyKey: randomUUID(), action: "authorize", quoteId: "A", amountFx: 18_500 };
  const { version, task } = structuredClone(state);
  syncMarket(state, board(22_000, 22_500, "2026-12-05")); // same rates: nothing to re-price
  assert.equal(state.version, version);
  assert.equal(state.task!.id, task!.id);
  syncMarket(state, board(20_710, 20_860));
  assert.equal(state.version, version + 1);
  assert.notEqual(state.task!.id, task!.id);
  assert.deepEqual(state.task!.quotes.map(quote => [quote.rateE5, quote.totalTwdMinor]), [[20_710, 393_135], [20_860, 385_910]]);
  assert.equal(state.task!.recommendedQuoteId, "B");
  assert.throws(() => apply(structuredClone(state), stale, state.board), BankingError);
  // A command sent while the rate moves is refused by the same check, before any money moves.
  const fresh = missionState();
  const command = { runId: fresh.runId, version: fresh.version, idempotencyKey: randomUUID(), action: "authorize", quoteId: "A", amountFx: 18_500 };
  assert.throws(() => apply(structuredClone(fresh), command, board(21_000)), BankingError);
  fresh.task!.expiresAt = new Date(0).toISOString();
  syncMarket(fresh, B);
  assert.equal(fresh.task!.status, "awaiting_authorization");
  assert.ok(Date.parse(fresh.task!.expiresAt) > Date.now());
  assert.deepEqual(fresh.wallet, createState().wallet);
});

test("daily allowance spreads what is left over the days still ahead", () => {
  const state = missionState(); // 2026-12-09 → 2026-12-13, budget NT$30,000, ticket NT$12,800, reserve NT$5,000
  const allowance = (today: string) => dailyAllowance(state.mission!, state.wallet, M.spotSellE5, today);
  assert.deepEqual(allowance("2026-12-01"), { daysLeft: 5, leftTwdMinor: 1_220_000, perDayTwdMinor: 244_000 });
  assert.equal(allowance("2026-12-12").daysLeft, 2);
  assert.equal(allowance("2026-12-20").daysLeft, 1);
});

test("estimates come from the published statistics", () => {
  assert.deepEqual([DEFAULT_NIGHTS, DAILY_SPEND_JPY, DAILY_CASH_JPY], [6, 27_500, 4_100]);
  assert.deepEqual(COMFORT_BANDS, { typicalFromJpy: 17_300, comfortableFromJpy: 37_700, scaleJpy: 55_000 });
});

test("budget comfort: per person per day after ticket and reserve, placed against the survey average", () => {
  const comfort = (budgetTwd: number, days = 7, people = 1) => budgetComfort(budgetTwd * 100, 1_780_000, days, people, M.spotSellE5);
  assert.deepEqual([comfort(30_000).level, comfort(58_000).level, comfort(100_000).level], ["lean", "typical", "comfortable"]);
  assert.deepEqual([comfort(58_000).dailyJpy, comfort(58_000).percent], [26_104, 95]);
  assert.equal(comfort(58_000, 7, 2).dailyJpy, 13_052); // same money for two people is half as much each
  assert.equal(comfort(17_800).dailyJpy, 0);
  // At exactly the average, the split reproduces the survey: ¥10,300 a night, ¥5,900 a day on food.
  const average = budgetComfort(1_780_000 + 27_500 * 7 * 22, 1_780_000, 7, 1, M.spotSellE5);
  assert.deepEqual([average.percent, average.lodgingPerNightJpy, average.foodPerDayJpy, average.shoppingPerDayJpy], [100, 10_300, 5_900, 9_100]);
});

// Abbreviated copies of the real files, fetched on 2026-12-04.
const BOARD = "\uFEFF幣別,匯率,現金,即期,遠期10天,遠期30天,匯率,現金,即期,遠期10天,遠期30天\r\nUSD,本行買入,32.57500,32.92500,32.90500,32.83600,本行賣出,33.24500,33.02500,33.00900,32.94000\r\nJPY,本行買入,0.19580,0.20310,0.20310,0.20300,本行賣出,0.20860,0.20710,0.20720,0.20730\r\n\r\nKRW,本行買入,0.02321,0.00000,0.00000,0.00000,本行賣出,0.02711,0.00000,0.00000,0.00000";
const REFERENCE = "\uFEFF日期,美元_新台幣(匯率),人民幣_新台幣(匯率),歐元_美元(匯率),美元_日幣(匯率)\n20261202,32.991,4.953236,1.08545,160.94\n20261203,32.946,4.944931,1.08155,160.95\n";

test("rate sources: live board first, daily reference second, never a guess", async () => {
  const live = parseBoard(BOARD);
  assert.equal(live.source, "bot");
  assert.deepEqual(live.rates.JPY, { spotSellE5: 20_710, cashSellE5: 20_860, online: true });
  assert.deepEqual(live.rates.KRW, { spotSellE5: 2_711, cashSellE5: 2_711, online: false }); // notes only
  assert.deepEqual(parseReference(REFERENCE), { rates: { JPY: { spotSellE5: 20_670, cashSellE5: 20_820, online: true } }, source: "taifex", asOf: "2026-12-03" });
  // A currency the live source does not carry falls back to the dated snapshot, and says so.
  assert.deepEqual(marketOf(parseReference(REFERENCE), "KRW"), { currency: "KRW", ...SNAPSHOT.rates.KRW, source: "snapshot", asOf: SNAPSHOT.asOf });
  assert.equal(marketOf(live, "KRW").source, "bot");
  assert.throws(() => parseBoard("<!DOCTYPE html><title>Challenge Validation</title>"));
  assert.throws(() => parseBoard("JPY,本行買入,0,0,本行賣出,-,-"));
  const pages: Record<string, string> = { "/board": BOARD, "/blocked": "<html>Challenge Validation</html>", "/reference": REFERENCE };
  const server = createServer((request, response) => pages[request.url!] ? response.end(pages[request.url!]) : response.writeHead(503).end()).listen(0);
  const url = (path: string) => `http://localhost:${(server.address() as { port: number }).port}${path}`;
  try {
    assert.equal((await fetchBoard(url("/board"), url("/reference")))!.source, "bot");
    assert.equal((await fetchBoard(url("/blocked"), url("/reference")))!.source, "taifex");
    assert.equal(await fetchBoard(url("/down"), url("/down")), null);
  } finally { server.close(); }
});
