"use client";

import Link from "next/link";
import { CalendarDays, Check, CircleCheck, Clock3, MapPin, ShieldCheck, Sparkles, TrainFront, Wallet } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { LoadingPanel, PageHeading, Reveal } from "@/components/ui";
import { budgetSummary, cashGap } from "@/domain/finance";
import { twd, yen } from "@/domain/format";
import { BudgetChart } from "@/features/budget/budget-chart";

const days = [
  { day: 1, date: "12.02", title: "初見東京", detail: "成田機場・新宿", icon: "✈" },
  { day: 2, date: "12.03", title: "城市的節奏", detail: "明治神宮・澀谷", icon: "◈" },
  { day: 3, date: "12.04", title: "走進下町日常", detail: "淺草・晴空塔", icon: "◎" },
  { day: 4, date: "12.05", title: "收藏東京滋味", detail: "築地・銀座", icon: "◇" },
  { day: 5, date: "12.06", title: "把回憶帶回家", detail: "東京車站・返程", icon: "✧" },
];

export function JourneyView() {
  const { state } = useDemo();
  if (!state) return <LoadingPanel />;
  const { trip, wallet, task } = state;
  const budget = budgetSummary(trip, wallet);
  const gap = cashGap(trip, wallet);
  const completed = task.status === "completed";
  const rejected = task.status === "rejected";
  return <>
    <PageHeading eyebrow="A LITTLE LESS WORRY. A LOT MORE JOURNEY." title="旅途正好，資金就緒。" description="專心收藏風景，讓 Flow 為你照看旅途中的每一筆資金。">
      <span className="date-chip"><CalendarDays size={16} />2026.12.02 — 12.06</span>
    </PageHeading>
    <Reveal className="journey-hero">
      <div className="hero-content"><span className="trip-pill"><span />旅程進行中 · DAY 3 OF 5</span>
        <h2>Tokyo,<br /><em>at your pace.</em></h2><p>東京五天四夜・讓旅程，自在發生。</p>
        <div className="hero-meta"><span><MapPin size={15} />東京，日本</span><span><CalendarDays size={15} />5 天 4 夜</span></div>
      </div><div className="hero-caption"><span>35°42′ N · 139°47′ E</span><strong>東京</strong><span>THE ART OF SLOW TRAVEL</span></div>
    </Reveal>
    <div className="overview-grid">
      <Reveal className="panel budget-panel" delay={0.07}>
        <div className="panel-top"><span className="section-label">旅遊預算 <span>TRAVEL BUDGET</span></span><span className="soft-pill">預算內</span></div>
        <p className="number-label">剩餘旅遊預算</p><div className="hero-number"><span>NT$</span>{twd(budget.remainingTwdMinor)}<small>TWD</small></div>
        <p className="number-note">包含 NT${twd(wallet.reserveTwdMinor)} 緊急預備金</p>
        <div className="budget-track" aria-label="預算分配"><span className="track-spent" style={{ width: `${trip.spentTwdMinor / trip.budgetTwdMinor * 100}%` }} /><span className="track-available" style={{ width: `${budget.spendableTwdMinor / trip.budgetTwdMinor * 100}%` }} /><span className="track-reserve" style={{ width: `${wallet.reserveTwdMinor / trip.budgetTwdMinor * 100}%` }} /></div>
        <div className="budget-legend"><span><i className="dot spent" />已支出 <strong>{twd(trip.spentTwdMinor)}</strong></span><span><i className="dot available" />可消費 <strong>{twd(budget.spendableTwdMinor)}</strong></span><span><i className="dot reserve" />預備金 <strong>{twd(wallet.reserveTwdMinor)}</strong></span></div>
        <div className="budget-bottom"><div><span className="number-label">旅遊總預算</span><strong>NT${twd(trip.budgetTwdMinor)}</strong><p>資金轉換不重複計入消費</p></div><BudgetChart spentMinor={trip.spentTwdMinor} /></div>
      </Reveal>
      <Reveal className={`insight-panel ${completed ? "is-complete" : ""}`} delay={0.12}>
        <div className="panel-top"><span className="insight-icon"><Sparkles size={20} /></span><span className={`status-pill ${completed ? "success" : "warning"}`}>{completed ? "已完成" : rejected ? "已拒絕授權" : "待你確認"}</span></div>
        <p className="eyebrow">FLOW INSIGHT · 模擬分析</p>
        <h2>{completed ? <>現金已就位，<br />安心走下一站。</> : <>下一站的現金，<br />我先幫你想好了。</>}</h2>
        <p>{completed ? "模擬換匯完成，日圓錢包已足以支應後續行程，緊急預備金完整保留。" : `淺草小店與築地美食多需現金。依後續行程，你的日圓錢包還差 ¥${yen(gap)}。`}</p>
        <div className="insight-saving"><span>{completed ? "目前日圓錢包" : "已準備現金缺口方案"}</span><strong>¥{yen(completed ? wallet.jpy : task.gapJpy)}<small> JPY</small></strong></div>
        <Link href="/autopilot" className="button primary full-width"><Sparkles size={16} />{completed ? "查看模擬交易收據" : rejected ? "查看任務紀錄" : "查看 Agent 建議"}</Link>
        <small className="insight-footnote"><ShieldCheck size={13} />每次資金移動，都由你決定</small>
      </Reveal>
    </div>
    <Reveal className="panel timeline-panel" delay={0.17}>
      <div className="panel-top"><div><span className="section-label">你的東京節奏</span><p className="section-subtitle">五天的風景，一路的從容。</p></div><span className="muted-label">JOURNEY TIMELINE</span></div>
      <div className="timeline-grid">{days.map(day => <div key={day.day} className={`day-card ${day.day === 3 ? "today" : ""} ${day.day < 3 ? "past" : ""}`}>
        <div className="day-top"><span>DAY {day.day}</span><span>{day.day < 3 ? <Check size={14} /> : day.day === 3 ? "TODAY" : day.date}</span></div>
        <div className="day-symbol" aria-hidden="true">{day.icon}</div><h3>{day.title}</h3><p>{day.detail}</p>
        <span className="day-note">{day.day < 3 ? "美好回憶，已收藏" : day.day === 3 ? "在地小店，備妥現金" : day.day === 4 ? "現金需求 ¥4,500" : "現金需求 ¥3,500"}</span>
      </div>)}</div>
    </Reveal>
    <Reveal className="journey-lower" delay={0.2}>
      <div className="panel cash-overview"><div className="panel-top"><span className="section-label"><Wallet size={17} />日圓現金概況</span><Link href="/wallet" className="text-link">查看錢包</Link></div>
        <div className="cash-stats"><div><span>目前持有</span><strong>¥{yen(wallet.jpy)}</strong></div><div><span>後續預計需求</span><strong>¥12,000</strong></div><div><span>預計缺口</span><strong className={gap ? "text-amber" : "text-green"}>¥{yen(gap)}</strong></div></div>
      </div>
      <div className="mindful-note"><span className="round-icon">{completed ? <CircleCheck size={21} /> : <TrainFront size={21} />}</span><div><strong>{completed ? "準備好，繼續出發。" : "今天，走進東京的生活裡。"}</strong><p>{completed ? "你的每一步，都有資金相伴。" : "下一站：淺草寺・仲見世通"}</p><span><Clock3 size={13} />Day 3 · 模擬行程</span></div></div>
    </Reveal>
  </>;
}
