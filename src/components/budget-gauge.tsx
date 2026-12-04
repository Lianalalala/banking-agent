"use client";

import { budgetComfort, COMFORT_BANDS } from "@/domain/finance";
import { yen } from "@/domain/format";
import { DAILY_SPEND_JPY } from "@/domain/sources";

const LEVELS = {
  lean: { title: "這個預算偏精省", text: "住宿或餐飲得選比平均便宜的。" },
  typical: { title: "這個預算屬於一般水準", text: "住宿、餐飲、交通可達平均水準。" },
  comfortable: { title: "這個預算相當寬裕", text: "住宿餐飲可升級，購物與體驗有餘裕。" },
};
const percentOfScale = (jpy: number) => `${Math.min(100, jpy / COMFORT_BANDS.scaleJpy * 100)}%`;

// A three-zone scale showing where the budget sits against average spending by visitors from Taiwan.
export function BudgetGauge({ budgetTwdMinor, fixedTwdMinor, days, people, rateE5 }: {
  budgetTwdMinor: number; fixedTwdMinor: number; days: number; people: number; rateE5: number;
}) {
  const comfort = budgetComfort(budgetTwdMinor, fixedTwdMinor, days, people, rateE5);
  const level = LEVELS[comfort.level];
  return <div className={`budget-gauge ${comfort.level}`}>
    <p className="gauge-title"><span className="gauge-icon" aria-hidden="true"><i /><i /><i /></span>{level.title}</p>
    <div className="gauge-bar" role="meter" aria-label="預算相對台灣旅客平均花費" aria-valuemin={0} aria-valuemax={COMFORT_BANDS.scaleJpy}
      aria-valuenow={Math.min(comfort.dailyJpy, COMFORT_BANDS.scaleJpy)} aria-valuetext={`${level.title}，每人每日約 ${comfort.dailyJpy} 日圓`}
      style={{ "--typical": percentOfScale(COMFORT_BANDS.typicalFromJpy), "--comfortable": percentOfScale(COMFORT_BANDS.comfortableFromJpy) } as React.CSSProperties}>
      <span className="gauge-marker" style={{ left: `clamp(8%, ${percentOfScale(comfort.dailyJpy)}, 92%)` }}><b>¥{yen(comfort.dailyJpy)}／人日</b></span>
    </div>
    <div className="gauge-scale" aria-hidden="true"><span>精省</span><span>一般 · 平均 ¥{yen(DAILY_SPEND_JPY)}</span><span>寬裕</span></div>
    <p>{level.text}約可分配：住宿 ¥{yen(comfort.lodgingPerNightJpy)}／晚 · 餐飲 ¥{yen(comfort.foodPerDayJpy)}／日 · 交通 ¥{yen(comfort.transportPerDayJpy)}／日 ·
      體驗 ¥{yen(comfort.experiencePerDayJpy)}／日 · 購物 ¥{yen(comfort.shoppingPerDayJpy)}／日</p>
  </div>;
}
