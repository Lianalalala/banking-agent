"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BellRing, Check, Fingerprint, ListChecks, LockKeyhole, Plane, ShieldCheck, Sparkles } from "lucide-react";
import { useDemo } from "@/components/demo";
import { PageHeading } from "@/components/shell";
import { budgetSummary, missionDays, TERMS } from "@/domain/finance";
import { twd } from "@/domain/format";
import { financialPassport, protectionChecklist } from "@/domain/mission";
import type { DemoState, Mission } from "@/domain/types";

const statusLabels = { pending: "尚未開始", in_progress: "處理中", needs_confirmation: "待你確認", completed: "已完成" };

// One step: confirm the intent and the trip details together, or say it is not a trip.
function MissionForm({ hint }: { hint: string }) {
  const { busy, act } = useDemo();
  const [form, setForm] = useState({ country: "JP", destination: "東京，日本", departureDate: "2026-12-09", returnDate: "2026-12-13", travelers: "旅客 1", budget: "30000" });
  const field = (name: keyof typeof form) => ({ value: form[name], disabled: busy,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [name]: event.target.value }) });
  function create(event: React.FormEvent) {
    event.preventDefault();
    void act({ action: "create-mission", profile: { country: form.country as Mission["country"], destination: form.destination,
      departureDate: form.departureDate, returnDate: form.returnDate, travelers: form.travelers.split(/[,，]/).map(name => name.trim()),
      budgetTwdMinor: form.budget.trim() ? Math.round(Number(form.budget) * 100) : null } });
  }
  return <form className="panel mission-form" onSubmit={create} aria-label="確認旅程資訊">
    <div className="panel-top"><div><span className="eyebrow">MOCK AGENT · 旅遊意圖待確認</span><h2>這筆交易，與你的旅行有關嗎？</h2></div><span className="soft-pill">Mock 預填 · 可修改</span></div>
    <p className="panel-footnote">{hint}東京五天四夜是展示預填，並非從商家名稱推論。</p>
    <div className="mission-fields">
      <label>目的地國家<select {...field("country")}><option value="JP">日本 · 支援 JPY 模擬估算</option><option value="other">其他 · 外幣估算待支援</option></select></label>
      <label>目的地城市<input required maxLength={60} {...field("destination")} /></label>
      <label>出發日期<input type="date" required {...field("departureDate")} /></label>
      <label>返程日期<input type="date" required min={form.departureDate} {...field("returnDate")} /></label>
      <label>旅客姓名／暱稱 · 多位以逗號分隔<input required {...field("travelers")} /><small>1–8 位，不需要真實姓名或證件</small></label>
      <label>旅遊總預算 · TWD<input type="number" min="17800" max="1000000" placeholder="留空，先以可用資金評估" {...field("budget")} /><small>包含機票 NT$12,800 與預備金 NT$5,000</small></label>
    </div>
    <p className="accounting-note"><ShieldCheck size={18} />機票已完成，不會再扣款，僅歸入此旅程支出一次。建立旅程不授權任何換匯或支付。</p>
    <div className="mission-actions"><button className="button primary" disabled={busy} type="submit">是，建立 Travel Mission <ArrowRight size={16} /></button>
      <button className="button secondary" disabled={busy} type="button" onClick={() => void act({ action: "decline-intent" })}>不是我的旅程</button></div>
  </form>;
}

function Passport({ state }: { state: DemoState }) {
  const { tasks, score } = financialPassport(state);
  const m = state.mission;
  return <section className="financial-passport" aria-labelledby="passport-title">
    <div className="passport-top"><div><span className="passport-kicker"><Fingerprint size={17} />TRAVELFLOW · FINANCIAL PASSPORT</span>
      <h2 id="passport-title">為每一次出發，準備到位。</h2></div><span className="passport-edition">MOCK<br />EDITION 02</span></div>
    <div className="passport-route"><div><span>DESTINATION</span><strong>{m ? m.destination : "下一站，等你確認"}</strong>
      <p>{m ? `${m.departureDate} → ${m.returnDate} · ${missionDays(m)} 天 · ${m.travelers.join("、")}` : "一筆交易，開啟專屬旅遊金融任務。"}</p></div><Plane size={32} strokeWidth={1.1} /></div>
    <div className="passport-stamps">{tasks.map(task => <div className={`passport-task ${task.status}`} key={task.id} data-testid={`passport-${task.id}`}>
      <div className="stamp-space">{task.status === "completed" ? <span className="passport-stamp" aria-label={`${task.id} 已完成印章`}><Check size={19} />READY</span>
        : <span className="stamp-placeholder" aria-hidden="true">{task.id[0]}</span>}</div>
      <h3>{task.id}<small>{task.label}</small></h3><span className="passport-status">{statusLabels[task.status]}</span><p>{task.detail}</p>
      {m && task.id === "Budget" && <a href="#mission-budget" className="passport-link">查看資金配置<ArrowUpRight size={13} /></a>}
      {m && task.id === "Exchange" && <Link href="/autopilot" className="passport-link">查看外幣準備<ArrowUpRight size={13} /></Link>}
      {m && task.id === "Protection" && <a href="#protection-preparation" className="passport-link">保障資訊清單<ArrowUpRight size={13} /></a>}
      {m && task.id === "Security" && <a href="#security-preparation" className="passport-link">海外交易準備<ArrowUpRight size={13} /></a>}
    </div>)}</div>
    <div className="passport-bottom"><div><span>PREPARATION SCORE</span><strong data-testid="preparation-score">{score}<small> / 100</small></strong></div>
      <div className="passport-progress"><div role="progressbar" aria-label="金融任務完成度" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${score}%` }} /></div><p>僅代表四項任務完成度，不代表旅遊安全性或信用評分。</p></div></div>
  </section>;
}

function Preparation({ state, m }: { state: DemoState; m: Mission }) {
  const { busy, act } = useDemo();
  const [draft, setDraft] = useState(m.protection);
  const [limit, setLimit] = useState(String(m.security.limitTwdMinor / 100));
  const budget = budgetSummary(m, state.wallet);
  const checklist = protectionChecklist(m);
  const validLimit = /^\d+$/.test(limit) && +limit >= 1000 && +limit <= 100000;
  const check = (label: string, checked: boolean, change: (value: boolean) => void) => <label className="consent-label" key={label}>
    <input type="checkbox" checked={checked} onChange={event => change(event.target.checked)} /><span>{label}</span></label>;
  return <>
    <section className="panel mission-budget" id="mission-budget" aria-labelledby="budget-title"><span className="eyebrow">BUDGET · {m.country === "JP" ? `每人每天 ¥${TERMS.dailyCashJpy} 現金 MOCK 估算` : "此目的地尚無外幣估算模型"}</span>
      <h2 id="budget-title" className="journey-section-title">預算與資金，分開看。</h2>
      <dl className="detail-list"><div><dt>旅遊總預算</dt><dd>{m.budgetTwdMinor === null ? "未設定" : `NT$${twd(m.budgetTwdMinor)}`}</dd></div>
        <div><dt>本旅程已支出 · 含機票</dt><dd>NT${twd(m.spentTwdMinor)}</dd></div>
        <div><dt>剩餘消費預算</dt><dd>{budget.remainingTwdMinor === null ? "未設定" : `NT$${twd(budget.remainingTwdMinor)}`}</dd></div>
        <div><dt>緊急預備金 · 不動用</dt><dd>NT${twd(state.wallet.reserveTwdMinor)}</dd></div>
        <div className="detail-total"><dt>可用資產估值 · 扣除預備金</dt><dd>NT${twd(budget.availableFundsTwdMinor)}</dd></div></dl>
      <p className="panel-footnote">預算是消費上限，與資產餘額分開；換匯本金不列為消費。確認配置只記錄，不移動任何款項。</p>
      <button className="button secondary full-width" disabled={busy || m.budgetReviewed} onClick={() => void act({ action: "review-budget" })}><Check size={16} />{m.budgetReviewed ? "資金配置已確認" : "確認資金配置"}</button>
    </section>
    <div className="preparation-cards">
      <section className="panel" id="protection-preparation" aria-labelledby="protection-title"><span className="eyebrow">PROTECTION · MOCK CHECKLIST</span><h2 id="protection-title">保障資料缺口，先整理清楚。</h2>
        <p>勾選表示資料來源或檢查項目已整理，並非保單驗證或投保。</p>
        <fieldset className="preparation-checks" disabled={busy}><legend>旅客資料與檢查紀錄</legend>
          {m.travelers.map((name, index) => check(`${name} · 保障資料來源已整理`, draft.travelerInfo[index], value => setDraft({ ...draft, travelerInfo: draft.travelerInfo.with(index, value) })))}
          {check("已列出信用卡附贈保障的待核對條件", draft.cardBenefits, cardBenefits => setDraft({ ...draft, cardBenefits }))}
          {check("已檢視海外醫療的資料需求", draft.medical, medical => setDraft({ ...draft, medical }))}
          {check("已檢視行李延誤的資料需求", draft.baggage, baggage => setDraft({ ...draft, baggage }))}
        </fieldset>
        <button className="button secondary full-width" disabled={busy} onClick={() => void act({ action: "review-protection", travelerInfo: draft.travelerInfo, cardBenefits: draft.cardBenefits, medical: draft.medical, baggage: draft.baggage })}><ListChecks size={16} />記錄健檢</button>
        <div className="protection-checklist" aria-label="保障待確認清單"><strong>已儲存的待確認清單 · {checklist.length} 項</strong>
          {checklist.length ? <ul>{checklist.map(item => <li key={item}>{item}</li>)}</ul> : <p><Check size={14} />健檢項目已記錄；不代表已投保或保障有效。</p>}</div>
      </section>
      <section className="panel" id="security-preparation" aria-labelledby="security-title"><span className="eyebrow">SECURITY · AUTHORIZED BY YOU</span><h2 id="security-title">出發前，檢查支付準備。</h2>
        <div className="security-summary"><LockKeyhole size={19} /><div><strong>模擬海外交易 · {m.security.overseasEnabled ? "已啟用" : "尚未啟用"}</strong><p>模擬單筆限額 NT${twd(m.security.limitTwdMinor)}</p></div></div>
        <label className="field-label">模擬信用卡單筆限額 · TWD（1,000–100,000）<input type="number" min="1000" max="100000" value={limit} disabled={busy} onChange={event => setLimit(event.target.value)} /></label>
        <button className="button primary full-width" disabled={busy || !validLimit} onClick={() => void act({ action: "configure-security", limitTwdMinor: +limit * 100 })}><ShieldCheck size={16} />授權啟用並套用 NT${validLimit ? twd(+limit * 100) : "—"} 限額</button>
        <p className="panel-footnote">Money Lens 的模擬卡片支付會核對此設定與限額；不改變真實卡片或銀行設定。</p>
      </section>
    </div>
  </>;
}

export default function JourneyPage() {
  const { state, busy, act } = useDemo();
  if (!state) return null;
  const { ticket, mission } = state;
  return <div className="mission-dashboard">
    <PageHeading eyebrow="EVENT-DRIVEN TRAVEL BANKING AGENT" title="從一筆交易，陪你出發。" description="Your journey begins with a transaction. 從交易情境出發，主動準備資金、外匯與金融任務。"><span className="mock-label"><Sparkles size={15} />MockAIProvider · 模擬模式</span></PageHeading>
    <div className="transaction-entry"><span className="transaction-entry-icon"><BellRing size={23} /></span><div><span className="eyebrow">TRANSACTION → INTENT → MISSION</span>
      <h2>{ticket ? `${ticket.merchant} · NT$${twd(ticket.amountMinor)}` : "下一趟旅程，也許已經開始了。"}</h2><p>{ticket ? "已完成的模擬機票交易通知，不會再次扣款。" : "模擬收到銀行交易，讓 Flow 提出旅遊需求確認。"}</p></div>
      {ticket ? <span className="soft-pill"><Check size={14} />COMPLETED · Mock</span>
        : <button className="button primary" disabled={busy} onClick={() => void act({ action: "receive-transaction" })}><Plane size={17} />模擬收到機票交易</button>}
    </div>
    {state.intent === "pending" && <MissionForm hint={ticket!.hint} />}
    {state.intent === "declined" && <div className="mission-declined" role="status"><ShieldCheck size={22} /><div><strong>已停止建立旅程。</strong><p>未建立 Travel Mission，沒有執行換匯、支付或設定。可使用「重置 Demo」重新展示。</p></div></div>}
    <Passport state={state} />
    {mission && <Preparation key={mission.id} state={state} m={mission} />}
  </div>;
}
