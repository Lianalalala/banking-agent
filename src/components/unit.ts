"use client";

import { useSyncExternalStore } from "react";
import { CURRENCIES, type Currency } from "@/domain/destinations";
import { fxToTwdMinor } from "@/domain/finance";
import { twd, yen } from "@/domain/format";

// Foreign amounts can be read in the trip currency or converted to TWD. The choice is a per-browser convenience
// kept in localStorage; it changes what is shown, never what is stored or charged.
export type Unit = "fx" | "twd";
const KEY = "travelflow-unit";
const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener(KEY, notify);
  return () => { window.removeEventListener("storage", notify); window.removeEventListener(KEY, notify); };
};
const read = (): Unit => { try { return localStorage.getItem(KEY) === "twd" ? "twd" : "fx"; } catch { return "fx"; } };
export const useUnit = () => useSyncExternalStore(subscribe, read, (): Unit => "fx");
export function setUnit(unit: Unit) {
  try { localStorage.setItem(KEY, unit); } catch { /* storage unavailable: the display simply stays in the trip currency */ }
  window.dispatchEvent(new Event(KEY));
}

// ["₩", "420,000"], or ["約 NT$", "11,386"] converted at rateE5 and rounded to whole dollars.
export const moneyParts = (unit: Unit, currency: Currency, rateE5: number) => (amount: number): [string, string] =>
  unit === "twd" ? ["約 NT$", twd(Math.round(fxToTwdMinor(amount, rateE5) / 100) * 100)] : [CURRENCIES[currency].symbol, yen(amount)];
export const money = (unit: Unit, currency: Currency, rateE5: number) => (amount: number) => moneyParts(unit, currency, rateE5)(amount).join("");
