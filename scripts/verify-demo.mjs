import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";

const base = new URL(process.env.DEMO_BASE_URL || "http://localhost:3100");
const endpoint = new URL("/api/demo", base);

async function open() {
  const response = await fetch(endpoint);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  assert.match(response.headers.get("vary"), /Cookie/);
  const cookie = response.headers.get("set-cookie").split(";")[0];
  assert.match(response.headers.get("set-cookie"), /HttpOnly/i);
  assert.match(response.headers.get("set-cookie"), /SameSite=strict/i);
  return { cookie, state: (await response.json()).state };
}

async function read(cookie) {
  const response = await fetch(endpoint, { headers: { Cookie: cookie } });
  assert.equal(response.status, 200);
  return (await response.json()).state;
}

async function post(cookie, command, status = 200, origin = base.origin) {
  const response = await fetch(endpoint, {
    method: "POST", headers: { Cookie: cookie, Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  const result = await response.json();
  assert.equal(response.status, status, JSON.stringify(result));
  return result.state ?? result;
}

function authorization(state, quoteId = "A") {
  return { action: "authorize", taskId: state.task.id, version: state.task.version,
    quoteId, amountJpy: 10000, currency: "JPY", consent: true, idempotencyKey: state.task.id };
}

for (const path of ["/", "/wallet", "/money-lens", "/autopilot"]) {
  const response = await fetch(new URL(path, base));
  assert.equal(response.status, 200, path);
  const html = await response.text();
  assert.match(html, /TravelFlow/);
  assert.match(html, /zh-Hant/);
  assert.doesNotMatch(html, /To get started, edit/);
}
console.log("PASS: all four page routes return TravelFlow HTML");

const a = await open();
const b = await open();
assert.notEqual(a.cookie, b.cookie);
assert.equal(a.state.task.gapJpy, 10000);
assert.equal(a.state.task.quotes[0].totalTwdMinor, 223000);
assert.equal(a.state.task.quotes[1].totalTwdMinor, 225000);
await post(a.cookie, authorization(a.state), 403, "https://untrusted.example");
await post("", authorization(a.state), 401);
await post(b.cookie, authorization(a.state), 409);
await post(a.cookie, { ...authorization(a.state), amountJpy: 1 }, 400);
await post(a.cookie, { ...authorization(a.state), currency: "TWD" }, 400);
await post(a.cookie, { ...authorization(a.state), consent: false }, 400);
await post(a.cookie, { ...authorization(a.state), version: 999 }, 409);
console.log("PASS: same-origin, session ownership, authorization, amount, currency and version validation");

const refused = await post(b.cookie, { action: "reject", taskId: b.state.task.id, version: 1 });
assert.equal(refused.task.status, "rejected");
assert.deepEqual(refused.wallet, b.state.wallet);
assert.deepEqual(refused.trip, b.state.trip);
assert.deepEqual(refused.transactions, b.state.transactions);
await post(b.cookie, authorization(b.state), 409);
console.log("PASS: rejecting leaves finances unchanged and blocks later authorization");

const results = await Promise.all(Array.from({ length: 8 }, () => post(a.cookie, authorization(a.state))));
assert.equal(new Set(results.map(s => s.receipt.id)).size, 1);
const posted = await read(a.cookie);
assert.equal(posted.wallet.twdMinor, 1733000);
assert.equal(posted.wallet.jpy, 12000);
assert.equal(posted.wallet.reserveTwdMinor, 500000);
assert.equal(posted.trip.spentTwdMinor, 1003000);
assert.equal(posted.transactions.length, 5);
assert.equal(posted.receipt.simulated, true);
assert.deepEqual((await read(b.cookie)).wallet, b.state.wallet);
console.log("PASS: 8 parallel requests produce one receipt and one debit; other session unchanged");

const reset = await post(a.cookie, { action: "reset", runId: posted.runId, version: posted.version });
assert.equal(reset.wallet.jpy, 2000);
assert.equal(reset.receipt, null);
assert.equal(reset.transactions.length, 4);
await post(a.cookie, authorization(a.state), 409);
const optionB = await post(a.cookie, authorization(reset, "B"));
assert.equal(optionB.wallet.twdMinor, 1731000);
assert.equal(optionB.trip.spentTwdMinor, 1000000);
assert.equal(optionB.wallet.jpy, 12000);
console.log("PASS: reset invalidates old authorization; B converts assets without reducing expense budget");

const funded = await post(a.cookie, { action: "load-scenario", runId: optionB.runId, version: optionB.version,
  scenarioId: "extra-shopping", consent: true });
const purchase = { action: "purchase", runId: funded.runId, version: funded.version, idempotencyKey: randomUUID(),
  title: "HTTP 額外購物", amountJpy: 4800, currency: "JPY", method: "cash", allocation: "extra", cashNeedId: null, consent: true };
await post(a.cookie, { ...purchase, consent: false }, 400);
await post(a.cookie, { ...purchase, currency: "TWD" }, 400);
await post(b.cookie, purchase, 409);
const purchases = await Promise.all(Array.from({ length: 8 }, () => post(a.cookie, purchase)));
assert.equal(new Set(purchases.map(s => s.task.id)).size, 1);
const purchased = await read(a.cookie);
assert.equal(purchased.wallet.jpy, 7200);
assert.equal(purchased.trip.spentTwdMinor, 1108600);
assert.equal(purchased.task.gapJpy, 4800);
assert.equal(purchased.task.recommendedQuoteId, "B");
assert.equal(purchased.transactions.filter(item => item.kind === "purchase").length, 1);
await post(a.cookie, { ...purchase, amountJpy: 4700 }, 409);
const replenished = await post(a.cookie, { ...authorization(purchased, "B"), amountJpy: 4800 });
assert.equal(replenished.wallet.jpy, 12000);
assert.equal(replenished.trip.spentTwdMinor, 1108600);
console.log("PASS: concurrent purchase posts once, recalculates budget, and prepares a new B quote requiring new authorization");

const planReady = await post(a.cookie, { action: "load-scenario", runId: replenished.runId, version: replenished.version,
  scenarioId: "extra-shopping", consent: true });
await post(a.cookie, purchase, 409);
const settled = await post(a.cookie, { ...purchase, runId: planReady.runId, version: planReady.version,
  idempotencyKey: randomUUID(), amountJpy: 1200, allocation: "planned", cashNeedId: "day3-local" });
assert.equal(settled.wallet.jpy, 10800);
assert.equal(settled.trip.cashNeeds[0].settledJpy, 1200);
assert.equal(settled.task.status, "monitoring");
assert.equal(settled.task.quotes.length, 0);
console.log("PASS: planned purchase settles itinerary demand and avoids double funding");

const itineraryCommand = { action: "add-itinerary", runId: settled.runId, version: settled.version,
  idempotencyKey: randomUUID(), eventId: "day4-excursion", consent: true };
const changed = await post(a.cookie, itineraryCommand);
assert.deepEqual(changed.wallet, settled.wallet);
assert.equal(changed.trip.spentTwdMinor, settled.trip.spentTwdMinor);
assert.equal(changed.task.gapJpy, 4000);
assert.equal(changed.task.recommendedQuoteId, "B");
assert.deepEqual(await post(a.cookie, itineraryCommand), changed);
await post(a.cookie, { ...itineraryCommand, version: changed.version, idempotencyKey: randomUUID() }, 409);
console.log("PASS: itinerary event changes forecast only and cannot duplicate demand");

const morning = await post(a.cookie, { action: "reset", runId: changed.runId, version: changed.version });
const dayCommand = { action: "configure-day", runId: morning.runId, version: morning.version,
  idempotencyKey: randomUUID(), planningMode: "spontaneous", budgetTwdMinor: null,
  preferences: { origin: "shinjuku", duration: "full-day", activity: "day-trip" }, consent: true };
await post(a.cookie, { ...dayCommand, preferences: { ...dayCommand.preferences, origin: "unknown" } }, 400);
await post(a.cookie, { ...dayCommand, consent: false }, 400);
await post(b.cookie, dayCommand, 409);
const dayResponses = await Promise.all(Array.from({ length: 6 }, () => post(a.cookie, { ...dayCommand, estimate: { cashHighJpy: 0 } })));
assert.equal(new Set(dayResponses.map(s => s.task.id)).size, 1);
const flexible = await read(a.cookie);
assert.equal(flexible.trip.budgetTwdMinor, null);
assert.equal(flexible.trip.planningMode, "spontaneous");
assert.equal(flexible.trip.cashNeeds.length, 1);
assert.equal(flexible.trip.dayPlan.estimate.costHighJpy, 7000);
assert.equal(flexible.trip.dayPlan.estimate.cashHighJpy, 4000);
assert.equal(flexible.task.gapJpy, 2000);
assert.equal(flexible.travelEvents.length, 1);
assert.deepEqual(flexible.wallet, morning.wallet);
assert.equal(flexible.trip.spentTwdMinor, morning.trip.spentTwdMinor);
await post(a.cookie, { ...dayCommand, budgetTwdMinor: 3000000 }, 409);
const morningFunded = await post(a.cookie, { ...authorization(flexible, "B"), amountJpy: 2000 });
assert.equal(morningFunded.wallet.jpy, 4000);
assert.equal(morningFunded.wallet.twdMinor, 1911000);
assert.equal(morningFunded.trip.budgetTwdMinor, null);
const dayPurchase = await post(a.cookie, { ...purchase, runId: morningFunded.runId, version: morningFunded.version,
  idempotencyKey: randomUUID(), amountJpy: 1000, allocation: "planned", cashNeedId: "spontaneous-day-3" });
assert.equal(dayPurchase.wallet.jpy, 3000);
assert.equal(dayPurchase.trip.dayPlan.consumedJpy, 1000);
assert.equal(dayPurchase.trip.spentTwdMinor, 1022000);
assert.equal(dayPurchase.trip.budgetTwdMinor, null);
assert.equal(dayPurchase.task.status, "monitoring");
console.log("PASS: unbudgeted morning plans recompute on the server, retry once, and safely fund then settle a planned expense");
const eventBase = s => ({ runId: s.runId, version: s.version, idempotencyKey: randomUUID(), consent: true });
const fresh = await open();
const notification = { ...eventBase(fresh.state), action: "receive-transaction" };
const eventResponses = await Promise.all(Array.from({ length: 8 }, () => post(fresh.cookie, notification)));
assert.equal(new Set(eventResponses.map(s => s.bankingJourney.transaction.id)).size, 1);
let journey = await read(fresh.cookie);
assert.equal(journey.bankingJourney.intent, "needs_confirmation");
assert.equal(journey.bankingJourney.mission, null);
assert.deepEqual(journey.wallet, fresh.state.wallet);
journey = await post(fresh.cookie, { ...eventBase(journey), action: "respond-travel-intent", eventId: journey.bankingJourney.transaction.id, accepted: false });
assert.equal(journey.bankingJourney.intent, "declined");
assert.deepEqual(journey.wallet, fresh.state.wallet);
assert.deepEqual(journey.transactions, fresh.state.transactions);
await post(fresh.cookie, authorization(fresh.state), 409);
journey = await post(fresh.cookie, { action: "reset", runId: journey.runId, version: journey.version });
assert.equal(journey.bankingJourney.transaction, null);
journey = await post(fresh.cookie, { ...eventBase(journey), action: "receive-transaction" });
journey = await post(fresh.cookie, { ...eventBase(journey), action: "respond-travel-intent", eventId: journey.bankingJourney.transaction.id, accepted: true });
const createMission = { ...eventBase(journey), action: "create-mission", eventId: journey.bankingJourney.transaction.id,
  profile: { country: "JP", destination: "東京，日本", departureDate: "2026-12-09", returnDate: "2026-12-13", travelers: ["旅客 1"], budgetTwdMinor: 3000000 } };
journey = await post(fresh.cookie, createMission);
await post(fresh.cookie, createMission);
assert.equal(journey.trip.spentTwdMinor, 1280000);
assert.equal(journey.transactions.length, 5);
assert.deepEqual(journey.wallet, fresh.state.wallet);
const mission = journey.bankingJourney.mission;
journey = await post(fresh.cookie, { ...eventBase(journey), action: "review-mission-budget", missionId: mission.id,
  missionVersion: mission.version, budgetTwdMinor: 3000000, reserveTwdMinor: 500000 });
const accountAuthorization = { ...authorization(journey), delivery: "jpy-account" };
await post(fresh.cookie, { ...accountAuthorization, delivery: "physical-cash" }, 400);
const accountResponses = await Promise.all(Array.from({ length: 8 }, () => post(fresh.cookie, accountAuthorization)));
assert.equal(new Set(accountResponses.map(s => s.receipt.id)).size, 1);
journey = await read(fresh.cookie);
assert.equal(journey.wallet.jpyAccount, 10000);
assert.equal(journey.wallet.jpy, 2000);
assert.equal(journey.wallet.twdMinor, 1733000);
assert.equal(journey.wallet.reserveTwdMinor, 500000);
assert.equal(journey.trip.spentTwdMinor, 1283000);
assert.equal(journey.transactions.filter(t => t.kind === "exchange").length, 1);
const cashCommand = { ...eventBase(journey), action: "withdraw-jpy-cash", missionId: mission.id, missionVersion: mission.version,
  currency: "JPY", amountJpy: 10000, feeTwdMinor: 0 };
await Promise.all(Array.from({ length: 6 }, () => post(fresh.cookie, cashCommand)));
journey = await read(fresh.cookie);
assert.equal(journey.wallet.jpyAccount, 0); assert.equal(journey.wallet.jpy, 12000);
assert.equal(journey.trip.spentTwdMinor, 1283000);
assert.equal(journey.transactions.filter(t => t.kind === "cash-transfer").length, 1);
await post(fresh.cookie, accountAuthorization);
assert.equal((await read(fresh.cookie)).wallet.twdMinor, 1733000);
console.log("PASS: transaction intent, refusal, reset, mission, independent FX account/cash, concurrent authorization and separately authorized withdrawal");
const protectionCommand = { ...eventBase(journey), action: "review-protection", missionId: mission.id, missionVersion: mission.version,
  travelerInfo: [true], cardBenefitsReviewed: true, medicalReviewed: true, baggageReviewed: true };
journey = await post(fresh.cookie, protectionCommand);
await post(fresh.cookie, protectionCommand);
assert.equal(journey.bankingJourney.mission.protection.travelerInfo.length, 1);
const securityCommand = { ...eventBase(journey), action: "configure-security", missionId: mission.id, missionVersion: mission.version,
  securityVersion: journey.bankingJourney.mission.security.version, overseasEnabled: true, limitTwdMinor: 5000000 };
await post(fresh.cookie, { ...securityCommand, consent: false }, 400);
await post(fresh.cookie, { ...securityCommand, securityVersion: 0 }, 409);
const settings = await Promise.all(Array.from({ length: 6 }, () => post(fresh.cookie, securityCommand)));
assert.ok(settings.every(s => s.bankingJourney.mission.security.version === 2));
journey = await read(fresh.cookie);
assert.equal(journey.bankingJourney.mission.security.limitTwdMinor, 5000000);
assert.equal(journey.trip.cardSecurity.overseasEnabled, true);
assert.equal(journey.wallet.twdMinor, 1733000);
assert.equal(journey.trip.spentTwdMinor, 1283000);
console.log("PASS: protection checklist and versioned, explicitly authorized security settings retry once without altering money");
console.log(`Integration checks passed: ${base.origin}`);
