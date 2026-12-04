"use client";

import { useState } from "react";
import { Compass, MapPin, ShieldCheck, Sparkles, Sun } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { Modal } from "@/components/ui";
import { budgetSummary, cashGap } from "@/domain/finance";
import { DAY_ACTIVITIES, DAY_DURATIONS, DAY_ORIGINS, previewDay } from "@/domain/day-planning";
import { twd, yen } from "@/domain/format";
import type { ConfigureDayCommand, DayActivity, DayDuration, DayOrigin, DayPreferences, DemoState, PlanningMode } from "@/domain/types";

export function DayPlanner({ state }: { state: DemoState }) {
  const { busy, error, act } = useDemo();
  const [mode, setMode] = useState<PlanningMode>(state.trip.planningMode);
  const [editing, setEditing] = useState(state.trip.planningMode === "spontaneous" && !state.trip.dayPlan);
  const [preferences, setPreferences] = useState<DayPreferences>(state.trip.dayPlan?.preferences ?? {
    origin: "shinjuku", duration: "full-day", activity: "neighborhood",
  });
  const [hasBudget, setHasBudget] = useState(state.trip.budgetTwdMinor !== null);
  const [budgetText, setBudgetText] = useState(state.trip.budgetTwdMinor === null ? "" : String(state.trip.budgetTwdMinor / 100));
  const [confirmation, setConfirmation] = useState<ConfigureDayCommand | null>(null);
  const totalMinor = /^\d+$/.test(budgetText) ? Number(budgetText) * 100 : NaN;
  const validBudget = !hasBudget || (Number.isSafeInteger(totalMinor) && totalMinor >= state.trip.spentTwdMinor + state.wallet.reserveTwdMinor && totalMinor <= 100_000_000);
  const proposedBudget = hasBudget && validBudget ? totalMinor : null;
  const preview = mode === "spontaneous" ? previewDay(state.trip, state.wallet, preferences) : null;
  const available = budgetSummary(state.trip, state.wallet).availableFundsTwdMinor;
  const restoredTrip = { ...state.trip, cashNeeds: state.trip.savedCashNeeds ?? state.trip.cashNeeds };
  const proposedGap = preview?.gapJpy ?? cashGap(restoredTrip, state.wallet);

  function chooseMode(next: PlanningMode) {
    setMode(next);
    setEditing(true);
    if (next !== mode && next === "spontaneous") setHasBudget(false);
  }
  function prepare() {
    if (!validBudget) return;
    setConfirmation({ action: "configure-day", runId: state.runId, version: state.version,
      idempotencyKey: crypto.randomUUID(), planningMode: mode,
      preferences: mode === "spontaneous" ? { ...preferences } : null,
      budgetTwdMinor: proposedBudget, consent: true });
  }
  async function apply() {
    if (confirmation && await act(confirmation)) { setConfirmation(null); setEditing(false); }
  }

  return <section id="today-plan" className="day-planner panel" aria-labelledby="day-planner-title">
    <div className="panel-top"><div><span className="eyebrow">MAKE ROOM FOR THE UNPLANNED.</span><h2 id="day-planner-title">今天想怎麼玩？</h2><p className="section-subtitle">有安排，就照自己的節奏；還沒決定，也能先看清資金。</p></div><span className="soft-pill"><Sun size={14} />DAY {state.trip.day}</span></div>
    <fieldset className="planning-modes" disabled={busy}><legend className="sr-only">今天的旅遊方式</legend>
      <label className={mode === "planned" ? "selected" : ""}><input type="radio" name="planning-mode" checked={mode === "planned"} onChange={() => chooseMode("planned")} /><div><strong>已有安排</strong><span>沿用旅程內的已知需求</span></div></label>
      <label className={mode === "spontaneous" ? "selected" : ""}><input type="radio" name="planning-mode" checked={mode === "spontaneous"} onChange={() => chooseMode("spontaneous")} /><div><strong>今天再決定</strong><span>選活動，先估算接下來費用</span></div></label>
    </fieldset>
    {!editing ? <div className="day-plan-summary"><span><Compass size={17} />{state.trip.dayPlan ? `${DAY_ORIGINS.find(item => item.id === state.trip.dayPlan!.preferences.origin)!.label}出發・${DAY_DURATIONS.find(item => item.id === state.trip.dayPlan!.preferences.duration)!.label}・${DAY_ACTIVITIES.find(item => item.id === state.trip.dayPlan!.preferences.activity)!.label}` : "目前沿用原定行程，尚未改動資金。"}</span>
      <button className="text-link" disabled={busy} onClick={() => setEditing(true)}>{state.trip.planningMode === "spontaneous" ? "修改今天的想法" : "調整安排與預算"}</button></div> : <>
      <div className="day-planner-grid"><div className="day-planner-inputs">
        {mode === "spontaneous" ? <>
          <div className="day-planner-selects"><div><label className="input-label" htmlFor="day-origin">目前從哪裡出發？</label><select id="day-origin" className="text-input" value={preferences.origin} disabled={busy} onChange={event => setPreferences({ ...preferences, origin: event.target.value as DayOrigin })}>{DAY_ORIGINS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></div>
            <div><label className="input-label" htmlFor="day-duration">想玩多久？</label><select id="day-duration" className="text-input" value={preferences.duration} disabled={busy} onChange={event => setPreferences({ ...preferences, duration: event.target.value as DayDuration })}>{DAY_DURATIONS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></div></div>
          <fieldset className="day-activities" disabled={busy}><legend>今天想做什麼？</legend>{DAY_ACTIVITIES.map(item => <label className={preferences.activity === item.id ? "selected" : ""} key={item.id}><input type="radio" name="day-activity" checked={preferences.activity === item.id} onChange={() => setPreferences({ ...preferences, activity: item.id as DayActivity })} /><span><strong>{item.label}</strong><small>{item.description}</small></span></label>)}</fieldset>
        </> : <p className="day-existing-note">沿用先前已知的行程需求。從隨興模式切回時，只恢復原定預測，不會撤銷已入帳的消費或換匯。</p>}
        <fieldset className="day-budget-options" disabled={busy}><legend>預算可以晚點再決定</legend><label><input type="radio" name="day-budget" checked={!hasBudget} onChange={() => setHasBudget(false)} /><span>先不設預算</span></label><label><input type="radio" name="day-budget" checked={hasBudget} onChange={() => setHasBudget(true)} /><span>設定旅遊總預算</span></label></fieldset>
        {hasBudget && <><label htmlFor="day-budget-total" className="input-label">旅遊總預算（台幣整數）</label><input id="day-budget-total" className="text-input" inputMode="numeric" value={budgetText} maxLength={7} disabled={busy} aria-invalid={!validBudget} onChange={event => setBudgetText(event.target.value)} /><p className={validBudget ? "input-help" : "input-error"}>需涵蓋已支出與預備金，至少 NT${twd(Math.ceil((state.trip.spentTwdMinor + state.wallet.reserveTwdMinor) / 100) * 100)}，最高 NT$1,000,000。</p></>}
      </div><div className="day-estimate" aria-live="polite" aria-atomic="true">
        <span className="mock-label"><Sparkles size={14} />活動選項・Mock 估算・尚未套用</span>
        <p className="number-label">{preview ? "接下來費用範圍" : "原定待支應需求"}</p>
        <strong className="day-estimate-range">{preview ? `¥${yen(preview.estimate.costLowJpy)}–${yen(preview.estimate.costHighJpy)}` : `¥${yen(restoredTrip.cashNeeds.filter(need => need.day >= state.trip.day).reduce((sum, need) => sum + need.jpy - need.settledJpy, 0))}`}</strong>
        {preview && <><span className="day-estimate-twd">約 NT${twd(preview.costLowTwdMinor)}–{twd(preview.costHighTwdMinor)}</span><dl className="detail-list">{preview.estimate.parts.map(part => <div key={part.label}><dt>{part.label}</dt><dd>¥{yen(part.lowJpy)}–{yen(part.highJpy)}</dd></div>)}</dl></>}
        <dl className="detail-list"><div><dt>可用資金 · 不含預備金</dt><dd>NT${twd(available)}</dd></div><div><dt>目前日圓錢包</dt><dd>¥{yen(state.wallet.jpy)}</dd></div>{preview && <div><dt>預估現金需求範圍</dt><dd>¥{yen(preview.estimate.cashLowJpy)}–{yen(preview.estimate.cashHighJpy)}</dd></div>}<div className="detail-total"><dt>按上緣估算的現金缺口</dt><dd className={proposedGap ? "text-amber" : "text-green"}>¥{yen(proposedGap)}</dd></div></dl>
        <p className="day-estimate-assumptions"><MapPin size={14} />以 {state.trip.travelersCount ?? 1} 人、接下來的活動估算。不含住宿、機票及未決定的日期。僅為展示範圍，非即時路線、商家價格或票價。</p>
      </div></div>
      <div className="day-planner-actions"><p><ShieldCheck size={15} />只更新需求與建議，不扣款；任何換匯都需要另行授權。</p><button className="button primary" disabled={busy || !validBudget} onClick={prepare}>{mode === "spontaneous" ? "套用今天的想法" : "確認沿用安排"}</button></div>
    </>}
    {confirmation && <Modal title="確認更新今天的安排" onClose={() => setConfirmation(null)} busy={busy}>
      <p className="modal-description">{confirmation.planningMode === "spontaneous" ? "將未完成的行程預測替換為這次選定的接下來活動；其他尚未決定日期的費用不會被當成已估算。" : "恢復原先保存的行程需求。"}已入帳的消費、錢包與預備金都不變。</p>
      <p className="accounting-note">{confirmation.budgetTwdMinor === null ? "先不設預算：顯示可用資金與活動估算，不顯示剩餘預算或預算占比。" : `明確設定旅遊總預算 NT$${twd(confirmation.budgetTwdMinor)}。`} 新方案仍需另外授權。</p>
      {error && <p className="input-error" role="alert">{error}</p>}
      <div className="modal-actions"><button className="button secondary" disabled={busy} onClick={() => setConfirmation(null)}>取消</button><button className="button primary" disabled={busy} onClick={() => void apply()}>{busy ? "更新中…" : "確認更新需求"}</button></div>
    </Modal>}
  </section>;
}
