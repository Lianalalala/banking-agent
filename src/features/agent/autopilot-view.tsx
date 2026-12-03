"use client";

import { useState } from "react";
import { Check, CheckCheck, CircleAlert, Clock3, Equal, LockKeyhole, ShieldCheck, Sparkles, X } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { LoadingPanel, Modal, PageHeading, Reveal } from "@/components/ui";
import { budgetSummary } from "@/domain/finance";
import { localTime, twd, yen } from "@/domain/format";
import { Receipt } from "@/features/wallet/receipt";
import type { ExchangeQuote } from "@/domain/types";

export function AutopilotView() {
  const { state, busy, error, act } = useDemo();
  const [choice, setChoice] = useState<"A" | "B">("A");
  const [confirming, setConfirming] = useState<ExchangeQuote | null>(null);
  const [consent, setConsent] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  if (!state) return <LoadingPanel />;
  const { task, wallet, trip, receipt } = state;
  const awaiting = task.status === "awaiting_authorization";
  const completed = task.status === "completed";
  const rejected = task.status === "rejected";
  const selectedId = receipt?.quoteId ?? choice;
  const quote = task.quotes.find(item => item.id === selectedId) ?? task.quotes[0];
  const best = task.quotes.find(item => item.id === task.recommendedQuoteId)!;
  const saving = Math.max(...task.quotes.map(item => item.totalTwdMinor)) - best.totalTwdMinor;

  function closeConfirmation() { setConfirming(null); setConsent(false); }
  async function authorize() {
    if (!state || !confirming || !consent) return;
    const success = await act({
      action: "authorize", taskId: state.task.id, version: state.task.version,
      quoteId: confirming.id, amountJpy: confirming.amountJpy,
      currency: "JPY", consent: true, idempotencyKey: state.task.id,
    });
    if (success) closeConfirmation();
  }
  async function reject() {
    if (!state) return;
    const success = await act({ action: "reject", taskId: state.task.id, version: state.task.version });
    if (success) setRejecting(false);
  }

  return <>
    <PageHeading eyebrow="PROACTIVE BY DESIGN. APPROVED BY YOU." title="把下一步，提前準備好。" description="Agent 看見需求、比較方案；每一次資金移動，都等你點頭。"><span className="mock-label"><Sparkles size={15} />MockAIProvider · 模擬模式</span></PageHeading>
    <Reveal className={`autopilot-banner ${completed ? "complete" : rejected ? "rejected" : ""}`}>
      <span className="autopilot-symbol">{completed ? <CheckCheck size={29} /> : rejected ? <ShieldCheck size={29} /> : <Sparkles size={29} />}</span>
      <div><span className="eyebrow">CASH READINESS AGENT</span><h2>{completed ? "模擬換匯完成。放心，繼續出發。" : rejected ? "已尊重你的決定，資金維持原樣。" : "偵測到現金缺口，方案已準備就緒。"}</h2><p>{completed ? "日圓已補足；僅手續費列為旅遊支出，緊急預備金完整保留。" : rejected ? "尚未執行換匯。若要重新體驗授權流程，可使用「重置 Demo」。" : "根據 Day 3–5 模擬行程，主動分析日圓現金需求。未經授權，不執行任何交易。"}</p></div>
      <span className={`status-pill ${completed ? "success" : rejected ? "neutral" : "warning"}`}>{completed ? "已完成" : rejected ? "已拒絕" : "等待授權"}</span>
    </Reveal>
    <div className="autopilot-grid">
      <div className="autopilot-main">
        <Reveal className="panel gap-analysis" delay={0.05}><div className="panel-top"><span className="section-label">現金缺口分析</span><span className="muted-label">方案準備時快照 · v{task.version}</span></div>
          <div className="gap-equation"><div><span>後續預計需求</span><strong>¥12,000</strong></div><span className="equation-symbol">−</span><div><span>原日圓錢包</span><strong>¥2,000</strong></div><Equal size={18} className="equation-symbol" /><div className="gap-result"><span>需補足日圓</span><strong>¥{yen(task.gapJpy)}</strong></div></div>
          <div className="needs-list">{trip.cashNeeds.map(need => <div key={need.day}><span className="need-day">DAY {need.day}</span><span>{need.label}</span><strong>¥{yen(need.jpy)}</strong></div>)}</div>
        </Reveal>
        <Reveal className="panel quotes-panel" delay={0.1}>
          <div className="panel-top"><div><span className="section-label">讓每一筆換匯，都更值得。</span><p className="section-subtitle">比較相同 ¥{yen(task.gapJpy)}，看台幣總成本。</p></div><span className="muted-label">模擬報價</span></div>
          <fieldset className="quote-grid" disabled={!awaiting || busy}><legend className="sr-only">選擇模擬換匯方案</legend>{task.quotes.map(item => <label key={item.id} className={`quote-card ${selectedId === item.id ? "selected" : ""}`}>
            <div className="quote-card-top"><span className="quote-name"><input type="radio" name="quote" value={item.id} checked={selectedId === item.id} onChange={() => setChoice(item.id)} />方案 {item.id}</span>{item.id === task.recommendedQuoteId && <span className="recommended"><Sparkles size={12} />推薦</span>}</div>
            <p className="quote-rate">{(item.rateMilli / 1000).toFixed(3)}<span>TWD / JPY</span></p>
            <dl className="quote-details"><div><dt>換匯本金</dt><dd>NT${twd(item.principalTwdMinor)}</dd></div><div><dt>手續費</dt><dd>NT${twd(item.feeTwdMinor)}</dd></div></dl>
            <div className="quote-total"><span>台幣總成本</span><strong>NT${twd(item.totalTwdMinor)}</strong></div>
          </label>)}</fieldset>
          <div className="recommendation-note"><Sparkles size={18} /><p><strong>建議方案 {best.id}，總成本省 NT${twd(saving)}。</strong>已將手續費納入比較，避免只看匯率或零手續費。</p></div>
          {awaiting ? <><div className="authorization-actions"><button className="button secondary" disabled={busy} onClick={() => setRejecting(true)}><X size={16} />拒絕授權</button><button className="button primary" disabled={busy} onClick={() => { setConfirming(quote); setConsent(false); }}><ShieldCheck size={17} />授權模擬換匯 · 方案 {choice}</button></div>
            <p className="authorization-footnote"><Clock3 size={13} />有效至 {localTime(task.expiresAt)}（台北） · 僅供模擬展示</p></> : <div className={`task-outcome ${completed ? "success" : ""}`}>{completed ? <Check size={18} /> : <ShieldCheck size={18} />}<span>{completed ? "任務已完成；相同授權重送不會重複扣款。" : "已拒絕授權，所有金融餘額維持不變。"}</span></div>}
        </Reveal>
        {receipt && <Reveal><Receipt receipt={receipt} /></Reveal>}
      </div>
      <div className="autopilot-aside">
        <Reveal className="panel activity-panel" delay={0.15}><div className="panel-top"><span className="section-label">Agent 任務紀錄</span><span className="activity-count">{task.events.length}</span></div>
          <ol className="activity-list">{task.events.map((event, index) => <li key={event.status} className={index === task.events.length - 1 ? "current" : ""}>
            <span className="activity-dot">{event.status === "rejected" ? <X size={12} /> : event.status === "awaiting_authorization" && awaiting ? <Clock3 size={12} /> : <Check size={12} />}</span>
            <strong>{event.title}</strong><p>{event.detail}</p><time dateTime={event.at}>{localTime(event.at)} · 台北</time>
          </li>)}</ol>
        </Reveal>
        <Reveal className="trust-panel" delay={0.2}><LockKeyhole size={23} /><h3>主動準備，由你掌舵。</h3><p>Mock Agent 使用固定規則與程式運算，未串接真實 AI 模型、銀行或即時匯率。</p><div><ShieldCheck size={16} /><span>預備金 NT${twd(wallet.reserveTwdMinor)} 完整保護</span></div></Reveal>
      </div>
    </div>
    {confirming && <Modal title="確認這次模擬換匯" onClose={closeConfirmation} busy={busy}>
      <div className="modal-simulation"><CircleAlert size={17} />模擬交易，不會移動真實資金</div>
      <dl className="detail-list"><div><dt>授權方案</dt><dd>方案 {confirming.id} · v{confirming.version}</dd></div><div><dt>換入日圓</dt><dd>¥{yen(confirming.amountJpy)} JPY</dd></div><div><dt>換匯本金</dt><dd>NT${twd(confirming.principalTwdMinor)}</dd></div><div><dt>手續費 · 計入支出</dt><dd>NT${twd(confirming.feeTwdMinor)}</dd></div><div className="detail-total"><dt>台幣總扣款</dt><dd>NT${twd(confirming.totalTwdMinor)}</dd></div><div><dt>換匯後日圓餘額</dt><dd>¥{yen(wallet.jpy + confirming.amountJpy)}</dd></div><div><dt>換匯後剩餘旅遊預算</dt><dd>NT${twd(budgetSummary(trip, wallet).remainingTwdMinor - confirming.feeTwdMinor)}</dd></div></dl>
      <p className="accounting-note"><ShieldCheck size={18} />換匯本金不計為旅遊支出，緊急預備金 NT$5,000 不變。</p>
      <label className="consent-label"><input type="checkbox" checked={consent} disabled={busy} onChange={event => setConsent(event.target.checked)} /><span>我已確認方案、金額與費用，授權執行本次模擬換匯。</span></label>
      {error && <p role="alert" className="input-error">{error}</p>}
      <div className="modal-actions"><button className="button secondary" disabled={busy} onClick={closeConfirmation}>返回比較</button><button className="button primary" disabled={!consent || busy} onClick={() => void authorize()}>{busy ? "驗證並執行中…" : "確認授權並執行"}</button></div>
    </Modal>}
    {rejecting && <Modal title="拒絕這次換匯授權？" onClose={() => setRejecting(false)} busy={busy}>
      <p className="modal-description">Agent 將結束這次任務，台幣、日圓與旅遊預算皆不會變動。後續現金缺口仍需自行留意。</p>
      {error && <p role="alert" className="input-error">{error}</p>}
      <div className="modal-actions"><button className="button secondary" disabled={busy} onClick={() => setRejecting(false)}>返回比較</button><button className="button danger" disabled={busy} onClick={() => void reject()}>{busy ? "處理中…" : "確認拒絕授權"}</button></div>
    </Modal>}
  </>;
}
