"use client";

import { useState } from "react";
import { ArrowRight, BellRing, Check, CircleAlert, Plane, ShieldCheck, Sparkles } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { Modal, PageHeading, Reveal } from "@/components/ui";
import type { DemoState } from "@/domain/types";
import type { MissionCommand, MissionProfile } from "@/domain/mission-types";
import { budgetSummary } from "@/domain/finance";
import { twd } from "@/domain/format";
import { FinancialPassport } from "./financial-passport";
import { PreparationCards } from "./preparation-cards";
import { missionCommandBase } from "./commands";

function MissionForm({ state }: { state: DemoState }) {
  const { busy, act } = useDemo();
  const [country, setCountry] = useState<"JP" | "other">("JP");
  const [destination, setDestination] = useState("東京，日本");
  const [departureDate, setDeparture] = useState("2026-12-09");
  const [returnDate, setReturn] = useState("2026-12-13");
  const [travelers, setTravelers] = useState("旅客 1");
  const [budget, setBudget] = useState("30000");
  const [consent, setConsent] = useState(false);
  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!consent || !state.bankingJourney.transaction) return;
    const profile: MissionProfile = { country, destination, departureDate, returnDate,
      travelers: travelers.split(/[,，]/).map(name => name.trim()), budgetTwdMinor: budget.trim() ? Math.round(Number(budget) * 100) : null };
    await act({ ...missionCommandBase(state), action: "create-mission", eventId: state.bankingJourney.transaction.id, profile });
  }
  return <form className="panel mission-form" onSubmit={event => void create(event)} aria-label="確認旅程資訊">
    <div className="panel-top"><div><span className="eyebrow">YOUR MISSION, YOUR DETAILS</span><h2>這次，想去哪裡？</h2></div><span className="soft-pill">Mock 預填 · 可修改</span></div>
    <p className="panel-footnote">東京五天四夜是展示預填，並非從商家名稱推論。請確認日期、同行者及預算，不必先排每日行程。</p>
    <div className="mission-fields">
      <label>目的地國家<select value={country} disabled={busy} onChange={event => { setCountry(event.target.value as "JP" | "other"); setDestination(event.target.value === "JP" ? "東京，日本" : ""); }}><option value="JP">日本 · 支援 JPY 模擬估算</option><option value="other">其他 · 外幣估算待支援</option></select></label>
      <label>目的地城市<input required maxLength={60} value={destination} disabled={busy} onChange={event => setDestination(event.target.value)} /></label>
      <label>出發日期<input type="date" required value={departureDate} disabled={busy} onChange={event => setDeparture(event.target.value)} /></label>
      <label>返程日期<input type="date" required min={departureDate} value={returnDate} disabled={busy} onChange={event => setReturn(event.target.value)} /></label>
      <label>旅客姓名／暱稱 · 多位以逗號分隔<input required maxLength={247} value={travelers} disabled={busy} onChange={event => setTravelers(event.target.value)} /><small>1–8 位，不需要真實姓名或證件</small></label>
      <label>旅遊總預算 · TWD<input type="number" min="17800" step="1" max="1000000" placeholder="留空，先以可用資金評估" value={budget} disabled={busy} onChange={event => setBudget(event.target.value)} /><small>包含機票 NT$12,800 與預備金 NT$5,000</small></label>
    </div>
    <p className="accounting-note"><CircleAlert size={18} />機票已完成，不會再扣款。新 Mission 僅將機票歸入此旅程支出一次；原 Day 3 歷史仍保留於 Wallet。</p>
    <label className="consent-label"><input type="checkbox" disabled={busy} checked={consent} onChange={event => setConsent(event.target.checked)} /><span>我已確認旅程資訊，建立模擬 Travel Mission；此步驟不授權換匯或支付。</span></label>
    <button className="button primary" disabled={busy || !consent} type="submit">建立 Travel Mission <ArrowRight size={16} /></button>
  </form>;
}

export function MissionDashboard() {
  const { state, busy, error, act } = useDemo();
  const [review, setReview] = useState<MissionCommand | null>(null);
  if (!state) return null;
  const b = state.bankingJourney;
  const m = b.mission;
  const budget = budgetSummary(state.trip, state.wallet);
  function reviewBudget() {
    if (!state || !m) return;
    setReview({ ...missionCommandBase(state), action: "review-mission-budget", missionId: m.id, missionVersion: m.version,
      budgetTwdMinor: state.trip.budgetTwdMinor, reserveTwdMinor: state.wallet.reserveTwdMinor });
  }
  return <div className="mission-dashboard">
    <PageHeading eyebrow="EVENT-DRIVEN TRAVEL BANKING AGENT" title="從一筆交易，陪你出發。" description="Your journey begins with a transaction. 從交易情境出發，主動準備資金、外匯與金融任務。"><span className="mock-label"><Sparkles size={15} />MockAIProvider · 模擬模式</span></PageHeading>
    <Reveal className="transaction-entry"><span className="transaction-entry-icon"><BellRing size={23} /></span><div><span className="eyebrow">TRANSACTION → INTENT → MISSION</span><h2>{b.transaction ? "一筆機票交易，可能是一趟新旅程。" : "下一趟旅程，也許已經開始了。"}</h2><p>{b.transaction ? "這是已完成的模擬交易通知，不會再次扣款。" : "模擬收到銀行交易，讓 Flow 提出旅遊需求確認。"}</p></div>
      {!b.transaction ? <button className="button primary" disabled={busy} onClick={() => void act({ ...missionCommandBase(state), action: "receive-transaction" })}><Plane size={17} />模擬收到機票交易</button> : <span className="soft-pill"><Check size={14} />COMPLETED · Mock</span>}
    </Reveal>
    {b.transaction && <section className="panel transaction-notification" aria-label="模擬銀行交易通知"><div><span className="section-label">Japan Airlines <span>AIRLINE</span></span><p>銀行交易事件 · {b.transaction.status} · TWD · Mock Data</p></div><strong>NT${twd(b.transaction.amountMinor)}</strong></section>}
    {b.intent === "needs_confirmation" && <section className="panel intent-card" aria-labelledby="intent-title"><span className="eyebrow">MOCK AGENT · 旅遊意圖待確認</span><h2 id="intent-title">這筆交易，與你的旅行有關嗎？</h2><p>{b.assessment?.reason}</p><div className="mission-actions">
      <button className="button primary" disabled={busy} onClick={() => void act({ ...missionCommandBase(state), action: "respond-travel-intent", eventId: b.transaction!.id, accepted: true })}>是，我正在準備旅行。</button><button className="button secondary" disabled={busy} onClick={() => void act({ ...missionCommandBase(state), action: "respond-travel-intent", eventId: b.transaction!.id, accepted: false })}>不是我的旅程。</button></div></section>}
    {b.intent === "declined" && <div className="mission-declined" role="status"><ShieldCheck size={22} /><div><strong>已停止建立旅程。</strong><p>未建立 Travel Mission，沒有執行換匯、支付或設定。可使用「重置 Demo」重新展示。</p></div></div>}
    {b.intent === "collecting" && <MissionForm key={state.runId} state={state} />}
    <Reveal><FinancialPassport state={state} onBudgetReview={reviewBudget} /></Reveal>
    {m && <div className="mission-context"><span className="soft-pill">TRAVEL MISSION · 已確認</span><p>{m.destination} · {m.travelers.join("、")} · {m.departureDate} — {m.returnDate}</p><p>{m.country === "JP" ? `Mock 估算：每人每天 ¥2,400 現金需求 × ${state.trip.totalDays} 天 × ${m.travelers.length} 人；其他費用未包含。` : "此目的地尚無外幣模型，不能將尚未估算視為需求零元。"}</p></div>}
    {m && <PreparationCards key={`${state.runId}:${m.id}`} state={state} />}
    {review && <Modal title="確認旅程資金配置" onClose={() => setReview(null)} busy={busy}><p className="modal-description">記錄本 Mission 的資金配置確認，不移動任何款項。</p><dl className="detail-list"><div><dt>本旅程已支出 · 含機票</dt><dd>NT${twd(state.trip.spentTwdMinor)}</dd></div><div><dt>剩餘消費預算</dt><dd>{budget.remainingTwdMinor === null ? "未設定" : `NT$${twd(budget.remainingTwdMinor)}`}</dd></div><div><dt>緊急預備金 · 不動用</dt><dd>NT${twd(state.wallet.reserveTwdMinor)}</dd></div><div><dt>可用資產估值 · 扣除預備金</dt><dd>NT${twd(budget.availableFundsTwdMinor)}</dd></div></dl>{error && <p role="alert" className="input-error">{error}</p>}<div className="modal-actions"><button className="button secondary" disabled={busy} onClick={() => setReview(null)}>返回檢查</button><button className="button primary" disabled={busy} onClick={async () => { if (await act(review)) setReview(null); }}>確認資金配置</button></div></Modal>}
  </div>;
}
