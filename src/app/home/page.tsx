"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, ArrowRight, BellRing, Check, CreditCard, PiggyBank, ShieldCheck } from "lucide-react";
import { BudgetGauge } from "@/components/budget-gauge";
import { useDemo } from "@/components/demo";
import { PageHeading } from "@/components/shell";
import { TripAdvice } from "@/components/trip-advice";
import { TripPrompt } from "@/components/trip-prompt";
import { CURRENCIES, DESTINATIONS, type Country } from "@/domain/destinations";
import { budgetSummary, dailyAllowance, missionDays } from "@/domain/finance";
import { addDays, today, twd } from "@/domain/format";
import { financialPassport, fixedCostTwdMinor } from "@/domain/mission";
import { DAILY_SPEND_JPY, DEFAULT_NIGHTS } from "@/domain/sources";
import type { TripDraft } from "@/domain/trip-draft";
import type { DemoState, Mission } from "@/domain/types";

const STEPS = ["刷機票", "出發前準備", "旅途中"];
const TASKS: Record<string, { label: string; href: string; cta: string; icon: React.ReactNode }> = {
  Exchange: { label: "換匯", href: "/autopilot", cta: "去換匯", icon: <ArrowLeftRight size={19} /> },
  Protection: { label: "保障", href: "/plan#protection", cta: "檢查保障缺口", icon: <ShieldCheck size={19} /> },
  Security: { label: "海外刷卡", href: "/plan#security", cta: "啟用海外刷卡", icon: <CreditCard size={19} /> },
  Budget: { label: "預算", href: "/plan#budget", cta: "調整預算", icon: <PiggyBank size={19} /> },
};

// One step: confirm it is a trip and fill in the few facts a card transaction cannot tell.
function MissionForm({ state }: { state: DemoState }) {
  const { busy, act } = useDemo();
  const fixedTwdMinor = fixedCostTwdMinor(state);
  const [form, setForm] = useState(() => {
    // Prefilled from survey averages: a ticket is typically bought weeks ahead, for a stay of about six nights.
    const departureDate = addDays(today(), 21);
    const typicalTwdMinor = DAILY_SPEND_JPY * (DEFAULT_NIGHTS + 1) * state.market.spotSellE5 / 1000;
    return { country: "JP" as Country, destination: "東京，日本", dailyCash: String(DESTINATIONS.JP.dailyCash), departureDate, returnDate: addDays(departureDate, DEFAULT_NIGHTS), travelers: "我",
      budget: String(Math.ceil((fixedTwdMinor + typicalTwdMinor) / 100_000) * 1000) };
  });
  // Fields the agent just filled stay highlighted until the traveller edits them.
  const [filled, setFilled] = useState<Set<string>>(new Set());
  const field = (name: keyof typeof form) => ({ value: form[name], disabled: busy, className: filled.has(name) ? "ai-filled" : undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setForm({ ...form, [name]: event.target.value }); unmark(name); } });
  const unmark = (name: string) => filled.has(name) && setFilled(new Set([...filled].filter(item => item !== name)));
  // Merges what the agent understood into the form; returns which draft fields were used.
  function applyDraft(draft: TripDraft) {
    const next = { ...form }, used: string[] = [], marks = new Set<string>();
    if (draft.country) { next.country = draft.country; next.dailyCash = String(DESTINATIONS[draft.country].dailyCash ?? ""); used.push("country"); marks.add("country"); }
    if (draft.country || draft.city) { next.destination = `${draft.city ?? DESTINATIONS[next.country].city}，${DESTINATIONS[next.country].name}`; marks.add("destination"); if (draft.city) used.push("city"); }
    if (draft.departureDate) {
      const length = Math.round((Date.parse(next.returnDate) - Date.parse(next.departureDate)) / 86_400_000);
      next.departureDate = draft.departureDate; next.returnDate = addDays(draft.departureDate, Math.max(length, 0)); used.push("departureDate"); marks.add("departureDate");
    }
    if (draft.returnDate && draft.returnDate >= next.departureDate) { next.returnDate = draft.returnDate; used.push("returnDate"); marks.add("returnDate"); }
    if (draft.travelers) { next.travelers = draft.travelers.join("、"); used.push("travelers"); marks.add("travelers"); }
    if (draft.budgetTwd) { next.budget = String(Math.max(draft.budgetTwd, Math.ceil(fixedTwdMinor / 100))); used.push("budgetTwd"); marks.add("budget"); }
    if (draft.dailyCash) { next.dailyCash = String(draft.dailyCash); used.push("dailyCash"); marks.add("dailyCash"); }
    setForm(next); setFilled(marks);
    return used;
  }
  // Choosing a country fills in a city and, where a statistic supports one, the daily cash estimate.
  const pick = (country: Country) => setForm({ ...form, country, destination: `${DESTINATIONS[country].city}，${DESTINATIONS[country].name}`, dailyCash: String(DESTINATIONS[country].dailyCash ?? "") });
  const place = DESTINATIONS[form.country], currency = CURRENCIES[place.currency];
  const travelers = form.travelers.split(/[,，、]/).map(name => name.trim()).filter(Boolean);
  const days = missionDays(form);
  const budgetTwdMinor = /^\d+$/.test(form.budget.trim()) ? Number(form.budget) * 100 : null;
  function create(event: React.FormEvent) {
    event.preventDefault();
    void act({ action: "create-mission", profile: { country: form.country, destination: form.destination, dailyCash: /^\d+$/.test(form.dailyCash) && +form.dailyCash > 0 ? +form.dailyCash : null,
      departureDate: form.departureDate, returnDate: form.returnDate, travelers, budgetTwdMinor } });
  }
  return <form className="panel mission-form" onSubmit={create} aria-label="確認旅程資訊">
    <h2>要去旅行嗎？確認一下，計畫馬上好。</h2>
    <TripPrompt disabled={busy} onDraft={applyDraft} />
    <div className="mission-fields">
      <label>國家<select value={form.country} disabled={busy} className={filled.has("country") ? "ai-filled" : undefined} onChange={event => { pick(event.target.value as Country); unmark("country"); }}>
        <option value="JP">日本</option><option value="KR">韓國</option>
        <optgroup label="東南亞">{(Object.keys(DESTINATIONS) as Country[]).filter(code => code !== "JP" && code !== "KR").map(code => <option key={code} value={code}>{DESTINATIONS[code].name}</option>)}</optgroup></select></label>
      <label>城市<input required maxLength={60} {...field("destination")} /></label>
      <label>出發<input type="date" required {...field("departureDate")} /></label>
      <label>返程<input type="date" required min={form.departureDate} {...field("returnDate")} /></label>
      <label>同行者（逗號分隔，最多 8 位）<input required {...field("travelers")} /></label>
      <label>總預算 NT$（含機票，可留空）<input type="number" min={fixedTwdMinor / 100} max="1000000" {...field("budget")} /></label>
      <label>每人每日現金 {currency.symbol}（{currency.name}，可留空）<input type="number" min="1" max="10000000" placeholder={place.dailyCash ? "" : "沒有統計可參考，請自行估算"} {...field("dailyCash")} /></label>
    </div>
    {place.note && <p className="panel-footnote">{place.note}</p>}
    {form.country === "JP" && budgetTwdMinor !== null && budgetTwdMinor >= fixedTwdMinor && days >= 1 && days <= 30 && travelers.length > 0 &&
      <BudgetGauge budgetTwdMinor={budgetTwdMinor} fixedTwdMinor={fixedTwdMinor} days={days} people={travelers.length} rateE5={state.market.spotSellE5} />}
    <div className="mission-actions"><button className="button primary" disabled={busy} type="submit">建立旅行計畫 <ArrowRight size={16} /></button></div>
  </form>;
}

// Where the traveller is in the journey, the single next thing to do, and the two phases side by side.
function Overview({ state, m }: { state: DemoState; m: Mission }) {
  const { tasks, score } = financialPassport(state);
  const ordered = Object.keys(TASKS).map(id => tasks.find(task => task.id === id)!);
  const next = ordered.find(task => task.status === "needs_confirmation");
  const allowance = dailyAllowance(m, state.wallet, state.market.spotSellE5, today());
  const budget = budgetSummary(m, state.wallet, state.market.spotSellE5);
  const spentPercent = m.budgetTwdMinor ? Math.min(100, Math.round(m.spentTwdMinor / m.budgetTwdMinor * 100)) : null;
  return <>
    <div className="next-step"><div><span className="eyebrow">下一步</span>
      <h2>{next ? `${TASKS[next.id].label}：${next.detail}` : "出發前的準備都完成了。"}</h2></div>
      <Link className="button" href={next ? TASKS[next.id].href : "/money-lens"}>{next ? TASKS[next.id].cta : "消費前先評估"} <ArrowRight size={16} /></Link></div>
    <TripAdvice missionId={m.id} />
    <div className="phase-grid">
      <section className="panel" aria-labelledby="before-title"><div className="panel-top"><h2 id="before-title" className="section-label">出發前準備</h2><span className="soft-pill">{score} / 100</span></div>
        <div className="prep-steps">{ordered.map(task => <Link key={task.id} href={TASKS[task.id].href} className={task.status}>
          <i>{task.status === "completed" ? <Check size={19} /> : TASKS[task.id].icon}</i>{TASKS[task.id].label}
          <small>{task.status === "completed" ? "已完成" : task.status === "pending" ? "待估算" : "待處理"}</small></Link>)}</div>
      </section>
      <section className="panel" aria-labelledby="during-title"><div className="panel-top"><h2 id="during-title" className="section-label">旅途中，避免超支</h2><span className="soft-pill">{allowance.daysLeft} 天</span></div>
        <div className="spend-summary">
          {spentPercent !== null && <div className="donut" style={{ "--value": spentPercent } as React.CSSProperties} role="img" aria-label={`預算已用 ${spentPercent}%`}><span>{spentPercent}%</span></div>}
          <dl><dt>{budget.remainingTwdMinor === null ? "可用資金" : "還能花"}</dt><dd>NT${twd(allowance.leftTwdMinor)}</dd><dt>平均每天</dt><dd>NT${twd(allowance.perDayTwdMinor)}</dd></dl></div>
        <div className="phase-actions"><Link className="button secondary" href="/money-lens">消費前先評估</Link><Link className="button secondary" href="/wallet">看錢包</Link></div>
      </section>
    </div>
  </>;
}

export default function HomePage() {
  const { state } = useDemo();
  if (!state) return null;
  const { ticket, mission } = state;
  const daysAway = mission && Math.round((Date.parse(mission.departureDate) - Date.parse(today())) / 86_400_000);
  const step = !mission ? 0 : daysAway! > 0 ? 1 : 2;
  return <div className="mission-dashboard">
    <PageHeading art="fuji" eyebrow="TravelFlow AI"
      title={!mission ? "從一筆交易，陪你出發。" : daysAway! > 0 ? `${mission.destination}，還有 ${daysAway} 天出發。` : `${mission.destination}，旅途愉快。`} />
    <ol className="journey-steps" aria-label="旅程階段">{STEPS.map((label, index) =>
      <li key={label} className={index < step ? "done" : index === step ? "current" : ""} aria-current={index === step ? "step" : undefined}>
        <span>{index < step ? <Check size={13} /> : index + 1}</span>{label}</li>)}</ol>
    {!mission && <div className="transaction-entry"><span className="transaction-entry-icon"><BellRing size={23} /></span>
      <div><h2>偵測到機票消費 · {ticket.merchant} NT${twd(ticket.amountMinor)}</h2><p>華南信用卡 · 已完成，不會再扣款</p></div>
    </div>}
    {!mission && <MissionForm state={state} />}
    {mission && <Overview state={state} m={mission} />}
  </div>;
}
