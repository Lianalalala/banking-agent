"use client";

import Link from "next/link";
import { CalendarDays, Check, CircleCheck, Clock3, MapPin, ShieldCheck, Sparkles, TrainFront, Wallet } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { LoadingPanel, PageHeading, Reveal } from "@/components/ui";
import { budgetSummary, cashGap, fundingGap, remainingCashNeeds } from "@/domain/finance";
import { twd, yen } from "@/domain/format";
import { BudgetChart } from "@/features/budget/budget-chart";
import { DailyBudget } from "@/features/budget/daily-budget";
import { TravelEvents } from "@/features/agent/travel-events";
import { DayPlanner } from "./day-planner";
import { DAY_ACTIVITIES } from "@/domain/day-planning";
import { MissionDashboard } from "@/features/mission/mission-dashboard";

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
  const mission = state.bankingJourney.mission;
  const timeline = mission ? Array.from({ length: trip.totalDays }, (_, index) => ({ day: index + 1, date: new Date(Date.parse(mission.departureDate) + index * 86400000).toISOString().slice(5, 10).replace("-", "."), title: `旅程第 ${index + 1} 天`, detail: "行程由你決定 · Mock 現金估算", icon: "◇" })) : days;
  const budget = budgetSummary(trip, wallet);
  const gap = cashGap(trip, wallet);
  const currencyFunded = mission && fundingGap(trip, wallet) === 0;
  const completed = task.status === "completed";
  const rejected = task.status === "rejected";
  const funded = gap === 0;
  const spontaneous = trip.planningMode === "spontaneous";
  const undecided = trip.fxSupported === false || spontaneous && !trip.dayPlan;
  return <>
    <MissionDashboard />
    <details className="journey-tools" open={!state.bankingJourney.transaction || !!mission}><summary>{mission ? "旅程預算與消費工具" : "既有 Day 3 Mock 展示 · 尚未與新交易關聯"}</summary>
    <PageHeading level={2} eyebrow="A LITTLE LESS WORRY. A LOT MORE JOURNEY." title={spontaneous ? "今天，照心情出發。" : "旅途正好，資金就緒。"} description={spontaneous ? "不必先排滿旅程。從今天的想法開始，讓資金跟上你的決定。" : "專心收藏風景，讓 Flow 為你照看旅途中的每一筆資金。"}>
      <span className="date-chip"><CalendarDays size={16} />{mission ? `${mission.departureDate} — ${mission.returnDate}` : "2026.12.02 — 12.06"}</span>
    </PageHeading>
    {trip.fxSupported !== false && <DayPlanner key={`${state.runId}:${mission?.id ?? "legacy"}`} state={state} />}
    <Reveal className="journey-hero">
      <div className="hero-content"><span className="trip-pill"><span />{mission ? "已確認旅程" : "旅程進行中"} · DAY {trip.day} OF {trip.totalDays}</span>
        <h2>{mission ? mission.destination : "Tokyo,"}<br /><em>at your pace.</em></h2><p>{mission ? "行程不必排滿，金融準備先到位。" : "東京五天四夜・讓旅程，自在發生。"}</p>
        <div className="hero-meta"><span><MapPin size={15} />{trip.destination}</span><span><CalendarDays size={15} />{trip.totalDays} 天 {Math.max(0, trip.totalDays - 1)} 夜</span></div>
      </div><div className="hero-caption"><span>35°42′ N · 139°47′ E</span><strong>{mission ? mission.destination.split("，")[0] : "東京"}</strong><span>THE ART OF SLOW TRAVEL</span></div>
    </Reveal>
    <Reveal delay={0.04}><DailyBudget state={state} /></Reveal>
    <div className="overview-grid">
      {trip.budgetTwdMinor !== null && budget.remainingTwdMinor !== null && budget.spendableTwdMinor !== null ? <Reveal className="panel budget-panel" delay={0.07}>
        <div className="panel-top"><span className="section-label">旅遊預算 <span>TRAVEL BUDGET</span></span><span className="soft-pill">預算內</span></div>
        <p className="number-label">剩餘旅遊預算</p><div className="hero-number"><span>NT$</span>{twd(budget.remainingTwdMinor)}<small>TWD</small></div>
        <p className="number-note">包含 NT${twd(wallet.reserveTwdMinor)} 緊急預備金</p>
        <div className="budget-track" aria-label="預算分配"><span className="track-spent" style={{ width: `${trip.spentTwdMinor / trip.budgetTwdMinor * 100}%` }} /><span className="track-available" style={{ width: `${budget.spendableTwdMinor / trip.budgetTwdMinor * 100}%` }} /><span className="track-reserve" style={{ width: `${wallet.reserveTwdMinor / trip.budgetTwdMinor * 100}%` }} /></div>
        <div className="budget-legend"><span><i className="dot spent" />已支出 <strong>{twd(trip.spentTwdMinor)}</strong></span><span><i className="dot available" />可消費 <strong>{twd(budget.spendableTwdMinor)}</strong></span><span><i className="dot reserve" />預備金 <strong>{twd(wallet.reserveTwdMinor)}</strong></span></div>
        <div className="budget-bottom"><div><span className="number-label">旅遊總預算</span><strong>NT${twd(trip.budgetTwdMinor)}</strong><p>資金轉換不重複計入消費</p></div><BudgetChart spentMinor={trip.spentTwdMinor} mission={!!mission} /></div>
      </Reveal> : <Reveal className="panel funds-panel" delay={0.07}>
        <div className="panel-top"><span className="section-label">旅遊資金 <span>TRAVEL FUNDS</span></span><span className="soft-pill">未設定預算</span></div>
        <p className="number-label">可用資金 · 不含預備金</p><div className="hero-number"><span>NT$</span>{twd(budget.availableFundsTwdMinor)}<small>TWD</small></div>
        <p className="number-note">台幣可動用餘額＋日圓展示估值；這不是你設定的消費預算。</p>
        <dl className="detail-list"><div><dt>可動用台幣</dt><dd>NT${twd(budget.liquidTwdMinor)}</dd></div><div><dt>日圓錢包</dt><dd>¥{yen(wallet.jpy)}</dd></div><div><dt>保留的緊急預備金</dt><dd>NT${twd(wallet.reserveTwdMinor)}</dd></div><div><dt>目前累計已支出</dt><dd>NT${twd(trip.spentTwdMinor)}</dd></div></dl>
        <p className="panel-footnote">未設定消費上限，不計算預算占比。日圓以固定展示匯率 0.220 折算；尚未決定的日期仍有未估算費用。</p>
      </Reveal>}
      <Reveal className={`insight-panel ${completed ? "is-complete" : ""}`} delay={0.12}>
        <div className="panel-top"><span className="insight-icon"><Sparkles size={20} /></span><span className={`status-pill ${funded && !undecided ? "success" : "warning"}`}>{undecided ? "等待今天的想法" : completed ? "已完成" : funded ? "持續留意" : rejected ? "已拒絕授權" : "待你確認"}</span></div>
        <p className="eyebrow">FLOW INSIGHT · 模擬分析</p>
        <h2>{mission && trip.fxSupported === false ? <>目的地已確認，<br />外幣需求仍待估算。</> : currencyFunded && gap > 0 ? <>外幣已準備，<br />現金還有下一步。</> : undecided ? <>先決定今天的心情，<br />再準備出發的資金。</> : funded ? <>現金已就位，<br />安心走下一站。</> : state.travelEvents.length ? <>旅程有了變化，<br />資金也跟著調整。</> : <>下一站的現金，<br />我先幫你想好了。</>}</h2>
        <p>{mission && trip.fxSupported === false ? "尚無此目的地的 Mock 外幣模型，未估算不代表需求為零。" : currencyFunded && gap > 0 ? `外幣帳戶已準備；實體現金仍差 ¥${yen(gap)}。前往 Autopilot 另行確認模擬領鈔，不需重複換匯。` : mission && !spontaneous ? `依你確認的天數與旅客數，實體現金需求尚差 ¥${yen(gap)}；外幣準備缺口 ¥${yen(fundingGap(trip, wallet))}。所有金額均由程式估算，非即時旅遊價格。` : undecided ? "還沒有活動資料，無法判斷今天的現金需求。從上方選擇起點、時間與偏好，就能先看模擬估算。" : spontaneous ? `按已選活動的現金估算上緣，目前${gap ? `還差 ¥${yen(gap)}，新方案等待授權` : "現金足夠"}。其他未決定日期尚未估算。` : funded ? "日圓足以支應尚未完成的行程，緊急預備金完整保留。新的消費或行程事件發生時，Flow 會再分析。" : state.travelEvents.length ? `${task.trigger}後，依尚未支應的行程，你的現金還差 ¥${yen(gap)}。新方案需要重新授權。` : `淺草小店與築地美食多需現金。依後續行程，你的日圓錢包還差 ¥${yen(gap)}。`}</p>
        <div className="insight-saving"><span>{currencyFunded && gap > 0 ? "待安排實體現金" : undecided || funded ? "目前日圓錢包" : "已準備現金缺口方案"}</span><strong>¥{yen(funded ? wallet.jpy : gap)}<small> JPY</small></strong></div>
        <Link href="/autopilot" className="button primary full-width"><Sparkles size={16} />{completed ? "查看模擬交易收據" : funded || rejected ? "查看任務紀錄" : "查看 Agent 建議"}</Link>
        <small className="insight-footnote"><ShieldCheck size={13} />每次資金移動，都由你決定</small>
      </Reveal>
    </div>
    <Reveal className="panel timeline-panel" delay={0.17}>
      <div className="panel-top"><div><span className="section-label">{mission ? "你的旅程節奏" : "你的東京節奏"}</span><p className="section-subtitle">{mission ? `${trip.totalDays} 天的留白，由你安排。` : "五天的風景，一路的從容。"}</p></div><span className="muted-label">JOURNEY TIMELINE</span></div>
      <div className="timeline-grid">{timeline.map(day => <div key={day.day} className={`day-card ${day.day === trip.day ? "today" : ""} ${day.day < trip.day ? "past" : ""}`}>
        <div className="day-top"><span>DAY {day.day}</span><span>{day.day < trip.day ? <Check size={14} /> : day.day === trip.day ? "TODAY" : day.date}</span></div>
        <div className="day-symbol" aria-hidden="true">{day.icon}</div><h3>{spontaneous && day.day >= trip.day ? day.day === trip.day && trip.dayPlan ? DAY_ACTIVITIES.find(item => item.id === trip.dayPlan!.preferences.activity)!.label : "留白，也很好" : day.title}</h3><p>{spontaneous && day.day >= trip.day ? day.day === trip.day && trip.dayPlan ? "依今天的想法準備" : "當天再決定" : day.detail}</p>
        <span className="day-note">{day.day < trip.day ? "美好回憶，已收藏" : (trip.fxSupported === false || spontaneous && (day.day > trip.day || !trip.dayPlan)) ? "尚未決定・費用未估算" : `待支應 ¥${yen(trip.cashNeeds.filter(need => need.day === day.day).reduce((sum, need) => sum + need.jpy - need.settledJpy, 0))}`}</span>
      </div>)}</div>
    </Reveal>
    <Reveal className="journey-lower" delay={0.2}>
      <div className="panel cash-overview"><div className="panel-top"><span className="section-label"><Wallet size={17} />日圓現金概況</span><Link href="/wallet" className="text-link">查看錢包</Link></div>
        <div className="cash-stats"><div><span>目前持有</span><strong>¥{yen(wallet.jpy)}</strong></div><div><span>{spontaneous ? "已知現金需求" : "後續待支應需求"}</span><strong>{undecided ? "待估算" : `¥${yen(remainingCashNeeds(trip))}`}</strong></div><div><span>預計缺口</span><strong className={gap ? "text-amber" : "text-green"}>{undecided ? "待估算" : `¥${yen(gap)}`}</strong></div></div>
      </div>
      <div className="mindful-note"><span className="round-icon">{completed ? <CircleCheck size={21} /> : <TrainFront size={21} />}</span><div><strong>{completed ? "準備好，繼續出發。" : "今天，走進東京的生活裡。"}</strong><p>{spontaneous ? "尚未決定的風景，先留給今天。" : completed ? "你的每一步，都有資金相伴。" : "下一站：淺草寺・仲見世通"}</p><span><Clock3 size={13} />Day {trip.day} · 模擬行程</span></div></div>
    </Reveal>
    <div className="journey-events"><TravelEvents events={state.travelEvents} /></div>
    </details>
  </>;
}
