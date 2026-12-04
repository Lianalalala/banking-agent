import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ruleDraft, SAMPLE_PROMPTS, sanitizeDraft } from "../src/domain/trip-draft.ts";

const TODAY = "2026-12-04";

test("sanitizeDraft keeps only values the mission form accepts", () => {
  const draft = sanitizeDraft({ country: "jp", city: "京都", departureDate: "2027-01-04", returnDate: "2027-01-08",
    travelers: ["我", "爸爸", "媽媽"], budgetTwd: 80_000.4, dailyCash: 5_000, summary: "帶爸媽去京都慢慢玩 5 天" }, TODAY);
  assert.deepEqual(draft, { country: "JP", city: "京都", departureDate: "2027-01-04", returnDate: "2027-01-08",
    travelers: ["我", "爸爸", "媽媽"], budgetTwd: 80_000, dailyCash: 5_000, summary: "帶爸媽去京都慢慢玩 5 天" });
  // Unsupported country, a past date, a 40-day trip, nine travellers and a negative budget are all dropped.
  const bad = sanitizeDraft({ country: "FR", departureDate: "2026-01-01", returnDate: "2027-02-20",
    travelers: Array.from({ length: 9 }, (_, i) => `人${i}`), budgetTwd: -5, summary: "巴黎" }, TODAY);
  assert.deepEqual(bad, { summary: "巴黎" });
  assert.deepEqual(sanitizeDraft("not an object", TODAY), { summary: "" });
});

test("ruleDraft reads the sample prompts", () => {
  const [kyoto, seoul, bangkok, bali] = SAMPLE_PROMPTS.map(text => ruleDraft(text, TODAY));
  assert.equal(kyoto.country, "JP"); assert.equal(kyoto.city, "京都");
  assert.deepEqual(kyoto.travelers, ["我", "爸爸", "媽媽"]); assert.equal(kyoto.budgetTwd, 80_000);
  assert.equal(kyoto.departureDate, "2027-01-03"); assert.equal(kyoto.returnDate, "2027-01-07");
  assert.equal(seoul.country, "KR"); assert.deepEqual(seoul.travelers, ["我", "男友"]); assert.equal(seoul.budgetTwd, undefined);
  assert.equal(bangkok.country, "TH"); assert.equal(bangkok.departureDate, "2026-12-20"); assert.equal(bangkok.returnDate, "2026-12-26");
  assert.deepEqual(bangkok.travelers, ["我"]); assert.equal(bangkok.budgetTwd, 30_000);
  assert.equal(bali.country, "ID"); assert.equal(bali.travelers?.length, 4);
});
