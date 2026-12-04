"use client";

import { useState } from "react";
import Link from "next/link";
import { Clapperboard, MapPlus, Play, SlidersHorizontal } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { Modal } from "@/components/ui";
import { DEMO_SCENARIOS, EXTRA_ITINERARY } from "@/mocks/scenarios";
import type { ItineraryCommand, ScenarioId } from "@/domain/types";

export function DemoDirector() {
  const { state, busy, error, act } = useDemo();
  const [choosing, setChoosing] = useState<ScenarioId | null>(null);
  const [itinerary, setItinerary] = useState<ItineraryCommand | null>(null);
  if (!state) return null;
  const scenario = DEMO_SCENARIOS.find(item => item.id === state.scenarioId)!;
  const missionFlow = state.bankingJourney.transaction !== null;
  const nextStep = missionFlow ? state.bankingJourney.intent === "declined" ? "已停止建立旅程；可重置 Demo 再次展示。"
    : state.bankingJourney.mission ? "確認 Passport 任務，前往 Autopilot 比較方案；金融操作仍需個別授權。"
    : "回 Journey 確認旅遊意圖與旅程資訊；尚未進行任何金融操作。"
    : state.scenarioId === "baseline" ? "首頁模擬收到機票交易；下方亦保留原 Day 3 資金展示。" : scenario.nextStep;
  const itineraryAdded = state.trip.cashNeeds.some(need => need.id === EXTRA_ITINERARY.id);

  async function loadScenario() {
    if (state && choosing && await act({ action: "load-scenario", runId: state.runId,
      version: state.version, scenarioId: choosing, consent: true })) setChoosing(null);
  }
  async function addItinerary() {
    if (itinerary && await act(itinerary)) setItinerary(null);
  }
  return <>
    <section className="scenario-bar" aria-label="Demo 情境控制">
      <span className="scenario-icon"><Clapperboard size={19} /></span>
      <div className="scenario-summary"><span>DEMO STORY <strong>{missionFlow ? "交易啟動旅程" : scenario.title}</strong></span><p>{nextStep}</p></div>
      <div className="scenario-actions">
        {state.scenarioId === "extra-shopping" && <Link href="/money-lens" className="button secondary compact"><Play size={14} />開始購物</Link>}
        {state.scenarioId === "itinerary-change" && <button className="button secondary compact" disabled={busy || itineraryAdded}
          onClick={() => setItinerary({ action: "add-itinerary", runId: state.runId, version: state.version,
            idempotencyKey: crypto.randomUUID(), eventId: "day4-excursion", consent: true })}><MapPlus size={15} />{itineraryAdded ? "行程已加入" : "加入 Day 4 行程"}</button>}
        <button className="button secondary compact" disabled={busy} onClick={() => setChoosing(state.scenarioId)}><SlidersHorizontal size={15} />切換情境</button>
      </div>
    </section>
    {choosing && <Modal title="選擇展示情境" onClose={() => setChoosing(null)} busy={busy}>
      <p className="modal-description">切換會重置此 Session 的操作。額外購物與行程情境會預載一筆已完成的模擬換匯測試資料。</p>
      <fieldset className="scenario-options" disabled={busy}><legend className="sr-only">展示情境</legend>
        {DEMO_SCENARIOS.map(item => <label className={choosing === item.id ? "selected" : ""} key={item.id}>
          <input type="radio" name="scenario" checked={choosing === item.id} onChange={() => setChoosing(item.id)} />
          <span><strong>{item.title}</strong><small>{item.description}</small></span>
        </label>)}
      </fieldset>
      {error && <p className="input-error" role="alert">{error}</p>}
      <div className="modal-actions"><button className="button secondary" disabled={busy} onClick={() => setChoosing(null)}>取消</button>
        <button className="button primary" disabled={busy} onClick={() => void loadScenario()}>{busy ? "載入中…" : "載入情境並重置"}</button></div>
    </Modal>}
    {itinerary && <Modal title="加入 Day 4 模擬行程" onClose={() => setItinerary(null)} busy={busy}>
      <p className="modal-description">臨時增加近郊交通與小店的現金需求 ¥4,000。這一步只更新預測，不扣款，也不計為已支出；Agent 會重新準備方案。</p>
      {error && <p className="input-error" role="alert">{error}</p>}
      <div className="modal-actions"><button className="button secondary" disabled={busy} onClick={() => setItinerary(null)}>取消</button>
        <button className="button primary" disabled={busy} onClick={() => void addItinerary()}>{busy ? "更新中…" : "確認加入行程"}</button></div>
    </Modal>}
  </>;
}
