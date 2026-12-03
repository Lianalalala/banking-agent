import { strict as assert } from "node:assert";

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
console.log(`Integration checks passed: ${base.origin}`);
