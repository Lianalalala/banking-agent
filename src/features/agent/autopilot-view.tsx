"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CheckCheck, CircleAlert, Clock3, Equal, LockKeyhole, ShieldCheck, Sparkles, X } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { LoadingPanel, Modal, PageHeading, Reveal } from "@/components/ui";
import { budgetSummary } from "@/domain/finance";
import { localTime, twd, yen } from "@/domain/format";
import { Receipt } from "@/features/wallet/receipt";
import { TravelEvents } from "./travel-events";
import { FxPreparation } from "@/features/mission/fx-preparation";
import type { AuthorizeCommand, ExchangeQuote, RejectCommand } from "@/domain/types";

interface Confirmation {
  command: AuthorizeCommand;
  quote: ExchangeQuote;
  walletAfterJpy: number;
  remainingAfterTwdMinor: number | null;
  availableAfterTwdMinor: number;
}

export function AutopilotView() {
  const { state, busy, error, act } = useDemo();
  const [choice, setChoice] = useState<{ taskId: string; quoteId: "A" | "B" } | null>(null);
  const [confirming, setConfirming] = useState<Confirmation | null>(null);
  const [consent, setConsent] = useState(false);
  const [rejecting, setRejecting] = useState<RejectCommand | null>(null);
  if (!state) return <LoadingPanel />;
  const { task, wallet, trip } = state;
  const accountDelivery = task.delivery === "jpy-account";
  const intentBlocked = !!state.bankingJourney.transaction && state.bankingJourney.intent !== "confirmed";
  const unsupported = trip.fxSupported === false;
  const receipt = state.receipt?.taskId === task.id ? state.receipt : null;
  const awaiting = !intentBlocked && task.status === "awaiting_authorization";
  const completed = task.status === "completed";
  const rejected = task.status === "rejected";
  const monitoring = task.status === "monitoring";
  const spontaneous = trip.planningMode === "spontaneous";
  const undecided = unsupported || spontaneous && !trip.dayPlan;
  const selectedId = receipt?.quoteId ?? (choice?.taskId === task.id ? choice.quoteId : task.recommendedQuoteId);
  const quote = task.quotes.find(item => item.id === selectedId);
  const best = task.quotes.find(item => item.id === task.recommendedQuoteId);
  const saving = best ? Math.max(...task.quotes.map(item => item.totalTwdMinor)) - best.totalTwdMinor : 0;
  const requiredAtAnalysis = task.cashNeedsSnapshot.filter(need => need.day >= trip.day).reduce((sum, need) => sum + need.jpy - need.settledJpy, 0);

  function closeConfirmation() { setConfirming(null); setConsent(false); }
  function prepareAuthorization() {
    if (!state || !quote) return;
    const after = budgetSummary({ ...trip, spentTwdMinor: trip.spentTwdMinor + quote.feeTwdMinor },
      { ...wallet, twdMinor: wallet.twdMinor - quote.totalTwdMinor, jpy: wallet.jpy + (accountDelivery ? 0 : quote.amountJpy), jpyAccount: (wallet.jpyAccount ?? 0) + (accountDelivery ? quote.amountJpy : 0) });
    setConfirming({ quote, command: { action: "authorize", taskId: task.id, version: task.version,
      quoteId: quote.id, amountJpy: quote.amountJpy, currency: "JPY", delivery: task.delivery, consent: true, idempotencyKey: task.id },
      walletAfterJpy: (accountDelivery ? wallet.jpyAccount ?? 0 : wallet.jpy) + quote.amountJpy,
      remainingAfterTwdMinor: after.remainingTwdMinor, availableAfterTwdMinor: after.availableFundsTwdMinor });
    setConsent(false);
  }
  async function authorize() {
    if (confirming && consent && await act(confirming.command)) closeConfirmation();
  }
  async function reject() {
    if (rejecting && await act(rejecting)) setRejecting(null);
  }

  return <>
    <PageHeading eyebrow="PROACTIVE BY DESIGN. APPROVED BY YOU." title="把下一步，提前準備好。" description="新的消費與行程，帶來新的資金建議；每一次移動，都等你點頭。"><span className="mock-label"><Sparkles size={15} />MockAIProvider · 模擬模式</span></PageHeading>
    {intentBlocked && <div className="mission-declined" role="status"><ShieldCheck size={21} /><div><strong>旅遊意圖尚未確認或已拒絕。</strong><p>請回 Journey 確認旅程；此交易目前不會執行金融操作。</p></div></div>}
    <FxPreparation />
    <Reveal className={`autopilot-banner ${!unsupported && (completed || monitoring) ? "complete" : rejected ? "rejected" : ""}`}>
      <span className="autopilot-symbol">{completed || monitoring ? <CheckCheck size={29} /> : rejected ? <ShieldCheck size={29} /> : <Sparkles size={29} />}</span>
      <div><span className="eyebrow">CASH READINESS AGENT</span><h2>{intentBlocked ? "此交易尚未建立旅遊金融任務。" : unsupported ? "此目的地的外幣需求仍待確認。" : undecided ? "今天還留白，先選一個想法。" : completed ? "模擬換匯完成。放心，繼續出發。" : monitoring ? accountDelivery ? "外幣資產已準備，實體現金請另行確認。" : "現金足夠，Flow 持續為你留意。" : rejected ? "已尊重你的決定，資金維持原樣。" : "偵測到現金缺口，方案已準備就緒。"}</h2>
        <p>{intentBlocked ? "旅遊意圖尚未確認或已拒絕，此處既有展示方案不能執行。回 Journey 確認旅程或重置 Demo。" : unsupported ? "目前只提供日本的 Mock 外幣估算。尚無模型不代表費用為零，也不表示資金已備妥。" : accountDelivery && (completed || monitoring) ? "外幣帳戶與實體現金分開管理。換匯本金不計支出；需要現金時請另外安排模擬領鈔。" : undecided ? "尚未選擇活動，無法判斷現金是否足夠。到 Journey 選起點、時間與偏好後，就能準備模擬估算。" : spontaneous ? `${task.trigger}：現金需求採活動估算上緣。未決定日期尚未估算，任何新換匯都需要你確認。` : completed ? "日圓已補足；僅手續費列為旅遊支出，緊急預備金完整保留。" : monitoring ? "原定消費已同步扣減待支應需求，目前不需換匯。下一筆事件發生後會再分析。" : rejected ? "這次方案沒有執行。新的消費或行程事件仍會觸發重新評估。" : `${task.trigger}：重新核對尚未支應的行程與現金，準備新方案。舊授權不會延用。`}</p></div>
      <span className={`status-pill ${!undecided && (completed || monitoring) ? "success" : rejected ? "neutral" : "warning"}`}>{intentBlocked ? "未建立旅程" : unsupported ? "待估算" : undecided ? "等待活動資訊" : completed ? "已完成" : monitoring ? "持續留意" : rejected ? "已拒絕" : "等待授權"}</span>
    </Reveal>
    <div className="autopilot-grid">
      <div className="autopilot-main">
        <Reveal className="panel gap-analysis" delay={0.05}><div className="panel-top"><span className="section-label">{accountDelivery ? "外幣資金缺口分析" : "現金缺口分析"}</span><span className="muted-label">分析時快照 · v{task.version}</span></div>
          {undecided ? <p className="panel-footnote">現金需求與缺口待估算；沒有行程資料不代表費用為零。</p> : <div className="gap-equation"><div><span>{spontaneous ? "已知活動需求上緣" : "待支應行程需求"}</span><strong>¥{yen(requiredAtAnalysis)}</strong></div><span className="equation-symbol">−</span><div><span>{accountDelivery ? "分析時現金＋外幣帳戶" : "分析時日圓錢包"}</span><strong>¥{yen(task.walletJpyAtAnalysis + (accountDelivery ? task.accountJpyAtAnalysis ?? 0 : 0))}</strong></div><Equal size={18} className="equation-symbol" /><div className="gap-result"><span>需補足日圓</span><strong>¥{yen(task.gapJpy)}</strong></div></div>}
          <div className="needs-list">{task.cashNeedsSnapshot.filter(need => need.day >= trip.day).map(need => <div key={need.id}><span className="need-day">DAY {need.day}</span><span>{need.label}</span><strong>¥{yen(need.jpy - need.settledJpy)}</strong></div>)}</div>
          <p className="panel-footnote">觸發原因：{task.trigger}。缺口最低為 0。{spontaneous ? `此為 ${trip.travelersCount ?? 1} 人的 Mock 活動估算，非即時路線、商家價格或票價；其他日期仍未估算。` : "原定消費會先從行程需求扣除，額外消費則保留原定需求。"}</p>
        </Reveal>
        {best ? <Reveal className="panel quotes-panel" delay={0.1}>
          <div className="panel-top"><div><span className="section-label">讓每一筆換匯，都更值得。</span><p className="section-subtitle">比較相同 ¥{yen(task.gapJpy)}，看台幣總成本。</p></div><span className="muted-label">模擬報價</span></div>
          <fieldset className="quote-grid" disabled={!awaiting || busy}><legend className="sr-only">選擇模擬換匯方案</legend>{task.quotes.map(item => <label key={item.id} className={`quote-card ${selectedId === item.id ? "selected" : ""}`}>
            <div className="quote-card-top"><span className="quote-name"><input type="radio" name="quote" value={item.id} checked={selectedId === item.id} onChange={() => setChoice({ taskId: task.id, quoteId: item.id })} />方案 {item.id}</span>{item.id === task.recommendedQuoteId && <span className="recommended"><Sparkles size={12} />推薦</span>}</div>
            <p className="quote-rate">{(item.rateMilli / 1000).toFixed(3)}<span>TWD / JPY</span></p>
            <dl className="quote-details"><div><dt>換匯本金</dt><dd>NT${twd(item.principalTwdMinor)}</dd></div><div><dt>手續費</dt><dd>NT${twd(item.feeTwdMinor)}</dd></div></dl>
            <div className="quote-total"><span>台幣總成本</span><strong>NT${twd(item.totalTwdMinor)}</strong></div>
          </label>)}</fieldset>
          <div className="recommendation-note"><Sparkles size={18} /><p><strong>建議方案 {best.id}，總成本省 NT${twd(saving)}。</strong>依本次金額重新計算本金與費用，金額改變時推薦也可能改變。</p></div>
          {awaiting ? <><div className="authorization-actions"><button className="button secondary" disabled={busy} onClick={() => setRejecting({ action: "reject", taskId: task.id, version: task.version })}><X size={16} />拒絕授權</button><button className="button primary" disabled={busy || !quote} onClick={prepareAuthorization}><ShieldCheck size={17} />授權模擬換匯 · 方案 {selectedId}</button></div>
            <p className="authorization-footnote"><Clock3 size={13} />有效至 {localTime(task.expiresAt)}（台北） · 僅供模擬展示</p></> : <div className={`task-outcome ${completed ? "success" : ""}`}>{completed ? <Check size={18} /> : <ShieldCheck size={18} />}<span>{intentBlocked ? "旅遊意圖尚未確認或已拒絕，無法授權此方案。" : completed ? "任務已完成；相同授權重送不會重複扣款。" : "已拒絕授權，這次方案未移動任何資金。"}</span></div>}
        </Reveal> : <section className="panel monitoring-panel"><span className="round-icon"><ShieldCheck size={23} /></span><h2>{unsupported ? "外幣需求待人工確認。" : undecided ? "先從今天的想法開始。" : "暫時不需要換匯。"}</h2><p>{unsupported ? "尚未提供這個目的地的外幣估算。" : accountDelivery ? "請核對上方外幣帳戶與實體現金，避免把已備妥的外幣再次換匯。" : undecided ? "不用先排完整旅程，也不必強迫設定預算。" : spontaneous ? "現金足以支應已知活動；其他未決定日期尚未估算。" : "現金足以支應剩餘行程。你可以繼續記錄消費，Flow 會依新事件更新預算與方案。"}</p><Link className="button secondary" href={undecided ? "/#today-plan" : "/money-lens"}>{undecided ? "決定今天想怎麼玩" : "記錄下一筆消費"}</Link></section>}
        {receipt && <Reveal><Receipt receipt={receipt} /></Reveal>}
        {state.taskHistory.length > 0 && <section className="panel task-history"><div className="panel-top"><span className="section-label">先前的資金任務</span><span className="muted-label">保留授權與變更脈絡</span></div>
          {[...state.taskHistory].reverse().map(previous => <div className="task-history-row" key={previous.id}><div><strong>{previous.trigger}</strong><span>分析缺口 ¥{yen(previous.gapJpy)} · v{previous.version}</span></div><span className="soft-pill">{previous.status === "completed" ? "已完成" : previous.status === "rejected" ? "已拒絕" : previous.status === "superseded" ? "舊方案已失效" : "已重新分析"}</span></div>)}
          <Link href="/wallet" className="text-link">查看所有模擬交易與最近一筆收據</Link>
        </section>}
      </div>
      <div className="autopilot-aside">
        <Reveal className="panel activity-panel" delay={0.15}><div className="panel-top"><span className="section-label">Agent 任務紀錄</span><span className="activity-count">{task.events.length}</span></div>
          <ol className="activity-list">{task.events.map((event, index) => <li key={event.status} className={index === task.events.length - 1 ? "current" : ""}>
            <span className="activity-dot">{event.status === "rejected" ? <X size={12} /> : event.status === "awaiting_authorization" && awaiting ? <Clock3 size={12} /> : <Check size={12} />}</span>
            <strong>{event.title}</strong><p>{event.detail}</p><time dateTime={event.at}>{localTime(event.at)} · 台北</time>
          </li>)}</ol>
        </Reveal>
        <TravelEvents events={state.travelEvents} />
        <Reveal className="trust-panel" delay={0.2}><LockKeyhole size={23} /><h3>主動準備，由你掌舵。</h3><p>Mock Agent 使用固定規則與程式運算，未串接真實 AI 模型、銀行或即時匯率。</p><div><ShieldCheck size={16} /><span>預備金 NT${twd(wallet.reserveTwdMinor)} 完整保護</span></div></Reveal>
      </div>
    </div>
    {confirming && <Modal title="確認這次模擬換匯" onClose={closeConfirmation} busy={busy}>
      <div className="modal-simulation"><CircleAlert size={17} />模擬交易，不會移動真實資金</div>
      <dl className="detail-list"><div><dt>授權方案</dt><dd>方案 {confirming.quote.id} · v{confirming.quote.version}</dd></div><div><dt>換入日圓</dt><dd>¥{yen(confirming.quote.amountJpy)} JPY</dd></div><div><dt>換匯本金</dt><dd>NT${twd(confirming.quote.principalTwdMinor)}</dd></div><div><dt>手續費 · 計入支出</dt><dd>NT${twd(confirming.quote.feeTwdMinor)}</dd></div><div className="detail-total"><dt>台幣總扣款</dt><dd>NT${twd(confirming.quote.totalTwdMinor)}</dd></div><div><dt>{accountDelivery ? "換匯後日圓外幣帳戶" : "換匯後日圓餘額"}</dt><dd>¥{yen(confirming.walletAfterJpy)}</dd></div><div><dt>{confirming.remainingAfterTwdMinor === null ? "換匯後預估可用資金" : "換匯後剩餘旅遊預算"}</dt><dd>NT${twd(confirming.remainingAfterTwdMinor ?? confirming.availableAfterTwdMinor)}</dd></div></dl>
      <p className="accounting-note"><ShieldCheck size={18} />{accountDelivery ? "入帳至模擬日圓外幣帳戶，不會增加實體現金；" : ""}換匯本金不計為支出，預備金 NT${twd(wallet.reserveTwdMinor)} 不變。</p>
      <label className="consent-label"><input type="checkbox" checked={consent} disabled={busy} onChange={event => setConsent(event.target.checked)} /><span>我已確認方案、金額與費用，授權執行本次模擬換匯。</span></label>
      {error && <p role="alert" className="input-error">{error}</p>}
      <div className="modal-actions"><button className="button secondary" disabled={busy} onClick={closeConfirmation}>返回比較</button><button className="button primary" disabled={!consent || busy} onClick={() => void authorize()}>{busy ? "驗證並執行中…" : "確認授權並執行"}</button></div>
    </Modal>}
    {rejecting && <Modal title="拒絕這次換匯授權？" onClose={() => setRejecting(null)} busy={busy}>
      <p className="modal-description">Agent 將結束這次任務，台幣、日圓與旅遊預算皆不會變動。後續現金缺口仍需自行留意。</p>
      {error && <p role="alert" className="input-error">{error}</p>}
      <div className="modal-actions"><button className="button secondary" disabled={busy} onClick={() => setRejecting(null)}>返回比較</button><button className="button danger" disabled={busy} onClick={() => void reject()}>{busy ? "處理中…" : "確認拒絕授權"}</button></div>
    </Modal>}
  </>;
}
