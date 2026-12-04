import type { ExpenseTransaction, Trip, Wallet } from "../domain/types.ts";

export function initialTrip(): Trip & { budgetTwdMinor: number } {
  return {
    destination: "東京，日本",
    day: 3,
    totalDays: 5,
    budgetTwdMinor: 3_000_000,
    spentTwdMinor: 1_000_000,
    planningMode: "planned", dayPlan: null, savedCashNeeds: null,
    cashNeeds: [
      { id: "day3-local", day: 3, label: "淺草散策・在地小店", jpy: 4_000, settledJpy: 0 },
      { id: "day4-food", day: 4, label: "築地市場・街邊美食", jpy: 4_500, settledJpy: 0 },
      { id: "day5-return", day: 5, label: "回程交通・旅途紀念", jpy: 3_500, settledJpy: 0 },
    ],
  };
}

export function initialWallet(): Wallet {
  return {
    // NT$20,000 remaining = NT$19,560 + existing ¥2,000 at 0.220.
    twdMinor: 1_956_000,
    jpy: 2_000,
    jpyAccount: 0,
    reserveTwdMinor: 500_000,
  };
}

export function initialTransactions(): ExpenseTransaction[] {
  return [
    { id: "demo-hotel", kind: "expense", title: "東京住宿 · 已入帳", spentTwdMinor: 550_000, at: "2026-12-02T06:00:00.000Z" },
    { id: "demo-food", kind: "expense", title: "餐飲與咖啡 · 已入帳", spentTwdMinor: 230_000, at: "2026-12-03T10:00:00.000Z" },
    { id: "demo-transit", kind: "expense", title: "交通票券 · 已入帳", spentTwdMinor: 140_000, at: "2026-12-03T11:00:00.000Z" },
    { id: "demo-shopping", kind: "expense", title: "旅途小物 · 已入帳", spentTwdMinor: 80_000, at: "2026-12-04T02:00:00.000Z" },
  ];
}
