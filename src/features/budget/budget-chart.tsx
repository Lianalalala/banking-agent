"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { useReducedMotion } from "motion/react";

export function BudgetChart({ spentMinor, mission = false }: { spentMinor: number; mission?: boolean }) {
  const reduced = useReducedMotion();
  const data = mission ? [{ day: "本 Mission", spent: spentMinor / 100 }] : [
    { day: "Day 1", spent: 5500 }, { day: "Day 2", spent: 9200 },
    { day: "Day 3", spent: spentMinor / 100 },
  ];
  return <div className="budget-chart" role="img" aria-label={mission ? `本 Mission 累計支出：台幣 ${spentMinor / 100} 元` : `累計支出：Day 1 台幣 5,500 元、Day 2 台幣 9,200 元、Day 3 台幣 ${spentMinor / 100} 元`}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <AreaChart data={data} margin={{ top: 10, right: 10, bottom: 0, left: 10 }}>
        <defs><linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#16846c" stopOpacity={0.17} /><stop offset="100%" stopColor="#16846c" stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid vertical={false} stroke="#edf0ee" />
        <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "#687a78", fontSize: 12 }} dy={5} />
        <Tooltip formatter={value => [`NT$${Number(value).toLocaleString("zh-TW")}`, "累計支出"]} contentStyle={{ borderRadius: 12, border: "1px solid #e1e8e4", fontSize: 14 }} />
        <Area type="monotone" dataKey="spent" stroke="#16846c" fill="url(#spendFill)" strokeWidth={2.5} dot={mission ? { r: 3 } : false} isAnimationActive={!reduced} />
      </AreaChart>
    </ResponsiveContainer>
  </div>;
}
