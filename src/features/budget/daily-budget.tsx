"use client";

import { CalendarCheck2, ShieldCheck } from "lucide-react";
import { budgetSummary, dailyAllowance, jpyToTwdMinor } from "@/domain/finance";
import { twd } from "@/domain/format";
import type { DemoState } from "@/domain/types";

export function DailyBudget({ state }: { state: DemoState }) {
  const daily = dailyAllowance(state.trip, state.wallet);
  if (state.trip.fxSupported === false) return <section className="daily-budget" aria-label="目的地費用待估算"><div className="daily-intro"><span className="round-icon"><CalendarCheck2 size={22} /></span><div><span className="eyebrow">MORE INFORMATION NEEDED</span><h2>先確認費用，再安排額度。</h2><p>此目的地尚無費用模型，不計算每日額度，也不把未估算的支出視為零。</p></div></div></section>;
  if (daily.dailyTwdMinor === null) {
    const plan = state.trip.dayPlan;
    return <section className="daily-budget" aria-label="未設定預算的資金概況"><div className="daily-intro"><span className="round-icon"><CalendarCheck2 size={22} /></span><div><span className="eyebrow">NO BUDGET REQUIRED TO BEGIN.</span><h2>先看資金，再決定今天。</h2><p>未設定消費上限；接下來還有 {daily.remainingDays} 天，未決定日期的費用尚未估算。</p></div></div>
      <div className="daily-figure"><span>可用資金 · 不含預備金</span><strong className="daily-number">NT${twd(budgetSummary(state.trip, state.wallet).availableFundsTwdMinor)}</strong></div>
      <div className="daily-commitment"><span><ShieldCheck size={15} />接下來活動費用範圍</span><strong>{plan ? `NT$${twd(jpyToTwdMinor(Math.max(0, plan.estimate.costLowJpy - plan.consumedJpy), 220))}–${twd(jpyToTwdMinor(Math.max(0, plan.estimate.costHighJpy - plan.consumedJpy), 220))}` : "選活動後估算"}</strong><small>{state.trip.travelersCount ?? 1} 人・Mock 估算・非即時價格</small></div></section>;
  }
  return <section className="daily-budget" aria-label="每日安全消費額">
    <div className="daily-intro"><span className="round-icon"><CalendarCheck2 size={22} /></span><div><span className="eyebrow">A LITTLE ROOM FOR SPONTANEITY.</span><h2>每天，留一點自在。</h2><p>已保留預備金與未支應行程費用，再分配給剩餘 {daily.remainingDays} 天。</p></div></div>
    <div className="daily-figure"><span>每日額外消費額</span><strong className="daily-number">NT${twd(daily.dailyTwdMinor)}</strong></div>
    <div className="daily-commitment"><span><ShieldCheck size={15} />待支應行程預留</span><strong>NT${twd(daily.committedTwdMinor)}</strong><small>{daily.needsExceedBudget ? "必要費用已超過可消費預算，建議調整行程。" : "參考匯率 0.220 · 費用另計"}</small></div>
  </section>;
}
