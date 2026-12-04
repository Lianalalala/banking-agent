import { assertInteger, cashGap, jpyToTwdMinor } from "./finance.ts";
import type { CashNeed, DayEstimate, DayPreferences, Trip, Wallet } from "./types.ts";

export const DAY_ORIGINS = [
  { id: "shinjuku", label: "新宿" }, { id: "asakusa", label: "淺草" }, { id: "tokyo-station", label: "東京車站" },
] as const;
export const DAY_DURATIONS = [{ id: "half-day", label: "半天" }, { id: "full-day", label: "一整天" }] as const;
export const DAY_ACTIVITIES = [
  { id: "neighborhood", label: "街區散步", description: "慢慢走，逛逛小店。" },
  { id: "food-markets", label: "市場與美食", description: "吃點在地滋味，留點現金。" },
  { id: "day-trip", label: "近郊走走", description: "多留一點交通與活動費用。" },
] as const;

// Fictional per-person remaining-day estimates, not routes, live fares or prices.
const ACTIVITIES = {
  neighborhood: { costs: [[400, 900], [900, 1800], [0, 600]], cash: [800, 2200] },
  "food-markets": { costs: [[600, 1200], [1200, 2400], [400, 1200]], cash: [1600, 3600] },
  "day-trip": { costs: [[1800, 3000], [1200, 2200], [800, 1800]], cash: [1600, 4000] },
} as const;

export function isDayPreferences(value: unknown): value is DayPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const input = value as DayPreferences;
  return DAY_ORIGINS.some(item => item.id === input.origin) &&
    DAY_DURATIONS.some(item => item.id === input.duration) &&
    DAY_ACTIVITIES.some(item => item.id === input.activity);
}

export function estimateDay(preferences: DayPreferences): DayEstimate {
  if (!isDayPreferences(preferences)) throw new Error("請選擇有效的起點、時間與活動。");
  const fixture = ACTIVITIES[preferences.activity];
  const ratio = preferences.duration === "half-day" ? 3 : 5;
  const originExtra = preferences.origin === "asakusa" ? [100, 300] : preferences.origin === "tokyo-station" ? [50, 150] : [0, 0];
  const labels = ["交通", "餐飲", "活動與小店"];
  const parts = fixture.costs.map(([low, high], index) => ({
    label: labels[index],
    lowJpy: Math.floor((low + (index === 0 ? originExtra[0] : 0)) * ratio / 5),
    highJpy: Math.ceil((high + (index === 0 ? originExtra[1] : 0)) * ratio / 5),
  }));
  return {
    parts, costLowJpy: parts.reduce((sum, part) => sum + part.lowJpy, 0),
    costHighJpy: parts.reduce((sum, part) => sum + part.highJpy, 0),
    cashLowJpy: Math.floor(fixture.cash[0] * ratio / 5),
    cashHighJpy: Math.ceil(fixture.cash[1] * ratio / 5),
  };
}

export function dayNeedId(day: number): string { return `spontaneous-day-${day}`; }

export function previewDay(trip: Trip, wallet: Wallet, preferences: DayPreferences) {
  const perPerson = estimateDay(preferences);
  const count = trip.travelersCount ?? 1;
  assertInteger(count, "旅客人數", 1);
  if (count > 8) throw new Error("最多支援 8 位旅客。");
  const estimate: DayEstimate = { costLowJpy: perPerson.costLowJpy * count, costHighJpy: perPerson.costHighJpy * count,
    cashLowJpy: perPerson.cashLowJpy * count, cashHighJpy: perPerson.cashHighJpy * count,
    parts: perPerson.parts.map(part => ({ ...part, lowJpy: part.lowJpy * count, highJpy: part.highJpy * count })) };
  const previous = trip.cashNeeds.find(need => need.id === dayNeedId(trip.day));
  const need: CashNeed = { id: dayNeedId(trip.day), day: trip.day,
    label: `今天再決定・${DAY_ACTIVITIES.find(item => item.id === preferences.activity)!.label}`,
    jpy: (previous?.settledJpy ?? 0) + estimate.cashHighJpy, settledJpy: previous?.settledJpy ?? 0 };
  // Applying a new idea replaces the unfinished forecast. It never posts expense.
  const future: Trip = { ...trip, planningMode: "spontaneous", cashNeeds: [need],
    dayPlan: { preferences: { ...preferences }, estimate, consumedJpy: 0 } };
  return { estimate, trip: future, gapJpy: cashGap(future, wallet),
    costLowTwdMinor: jpyToTwdMinor(estimate.costLowJpy, 220),
    costHighTwdMinor: jpyToTwdMinor(estimate.costHighJpy, 220) };
}
