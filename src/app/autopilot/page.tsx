"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CheckCheck, Clock3, Equal, ShieldCheck, Sparkles, X } from "lucide-react";
import { useDemo } from "@/components/demo";
import { Receipt } from "@/components/receipt";
import { NeedsMission, PageHeading } from "@/components/shell";
import { cashGap } from "@/domain/finance";
import { localTime, rate, twd, yen } from "@/domain/format";

export default function AutopilotPage() {
  const { state, busy, act } = useDemo();
  const [choice, setChoice] = useState<"A" | "B" | null>(null);
  if (!state) return null;
  const { task, wallet, mission } = state;
  const heading = <PageHeading eyebrow="PROACTIVE BY DESIGN. APPROVED BY YOU." title="把下一步，提前準備好。" description="新的消費帶來新的資金建議；每一次移動，都等你點頭。"><span className="mock-label"><Sparkles size={15} />MockAIProvider · 模擬模式</span></PageHeading>;
  if (!mission || !task) return <>{heading}<NeedsMission /></>;

  const supported = mission.country === "JP";
  const awaiting = task.status === "awaiting_authorization";
  const done = task.status === "completed" || task.status === "monitoring";
  const receipt = task.status === "completed" ? state.transactions.findLast(item => item.kind === "exchange") : undefined;
  const selectedId = receipt?.quoteId ?? choice ?? task.recommendedQuoteId;
  const quote = task.quotes.find(item => item.id === selectedId);
  const best = task.quotes.find(item => item.id === task.recommendedQuoteId);
  const physicalGap = cashGap(mission, wallet);
  const withdrawJpy = Math.min(physicalGap, wallet.jpyAccount);
  const banner = !supported ? { pill: "待估算", title: "此目的地的外幣需求仍待確認。", text: "目前只提供日本的 Mock 外幣估算。尚無模型不代表費用為零，也不表示資金已備妥。" }
    : task.status === "completed" ? { pill: "已完成", title: "模擬換匯完成。放心，繼續出發。", text: "外幣帳戶與實體現金分開管理。換匯本金不計支出；需要現金時請另外模擬領鈔。" }
    : task.status === "monitoring" ? { pill: "持續留意", title: "外幣資產已準備，Flow 持續為你留意。", text: "目前不需換匯。下一筆消費入帳後會再分析。" }
    : task.status === "rejected" ? { pill: "已拒絕", title: "已尊重你的決定，資金維持原樣。", text: "這次方案沒有執行。新的消費事件仍會觸發重新評估。" }
    : { pill: "等待授權", title: "偵測到外幣缺口，方案已準備就緒。", text: `${task.trigger}。舊授權不會延用，任何換匯都需要你確認。` };

  return <>
    {heading}
    <div className={`autopilot-banner ${supported && done ? "complete" : task.status === "rejected" ? "rejected" : ""}`}>
      <span className="autopilot-symbol">{done ? <CheckCheck size={29} /> : task.status === "rejected" ? <ShieldCheck size={29} /> : <Sparkles size={29} />}</span>
      <div><span className="eyebrow">CASH READINESS AGENT</span><h2>{banner.title}</h2><p>{banner.text}</p></div>
      <span className={`status-pill ${supported && done ? "success" : task.status === "rejected" ? "neutral" : "warning"}`}>{banner.pill}</span>
    </div>
    <div className="autopilot-grid">
      <div className="autopilot-main">
        <section className="panel gap-analysis"><div className="panel-top"><span className="section-label">外幣資金缺口分析</span><span className="muted-label">分析時快照</span></div>
          {supported ? <div className="gap-equation"><div><span>待支應行程需求</span><strong>¥{yen(task.requiredJpy)}</strong></div><span className="equation-symbol">−</span>
            <div><span>分析時現金＋外幣帳戶</span><strong>¥{yen(task.heldJpy)}</strong></div><Equal size={18} className="equation-symbol" />
            <div className="gap-result"><span>需補足日圓</span><strong>¥{yen(task.gapJpy)}</strong></div></div>
            : <p className="panel-footnote">現金需求與缺口待估算；沒有行程資料不代表費用為零。</p>}
          <div className="needs-list">{mission.cashNeeds.map(need => <div key={need.id}><span className="need-day">DAY {need.day}</span><span>{need.label}</span><strong>¥{yen(need.jpy - need.settledJpy)}</strong></div>)}</div>
          <p className="panel-footnote">觸發原因：{task.trigger}。原定消費會先從行程需求扣除，額外消費則保留原定需求。金額為 Mock 估算，非即時價格。</p>
        </section>
        {best && <section className="panel quotes-panel">
          <div className="panel-top"><div><span className="section-label">讓每一筆換匯，都更值得。</span><p className="section-subtitle">比較相同 ¥{yen(task.gapJpy)}，看台幣總成本。</p></div><span className="muted-label">模擬報價</span></div>
          <fieldset className="quote-grid" disabled={!awaiting || busy}><legend className="sr-only">選擇模擬換匯方案</legend>{task.quotes.map(item => <label key={item.id} className={`quote-card ${selectedId === item.id ? "selected" : ""}`}>
            <div className="quote-card-top"><span className="quote-name"><input type="radio" name="quote" checked={selectedId === item.id} onChange={() => setChoice(item.id)} />方案 {item.id}</span>{item.id === best.id && <span className="recommended"><Sparkles size={12} />推薦</span>}</div>
            <p className="quote-rate">{rate(item.rateMilli)}<span>TWD / JPY</span></p>
            <dl className="quote-details"><div><dt>換匯本金</dt><dd>NT${twd(item.principalTwdMinor)}</dd></div><div><dt>手續費 · 計入支出</dt><dd>NT${twd(item.feeTwdMinor)}</dd></div></dl>
            <div className="quote-total"><span>台幣總扣款</span><strong>NT${twd(item.totalTwdMinor)}</strong></div>
          </label>)}</fieldset>
          <div className="recommendation-note"><Sparkles size={18} /><p><strong>建議方案 {best.id}，總成本省 NT${twd(Math.max(...task.quotes.map(item => item.totalTwdMinor)) - best.totalTwdMinor)}。</strong>入帳至模擬日圓外幣帳戶；換匯本金不計為支出，預備金 NT${twd(wallet.reserveTwdMinor)} 不變。</p></div>
          {awaiting && quote ? <><div className="authorization-actions">
            <button className="button secondary" disabled={busy} onClick={() => void act({ action: "reject" })}><X size={16} />拒絕授權</button>
            <button className="button primary" disabled={busy} onClick={() => void act({ action: "authorize", quoteId: quote.id, amountJpy: quote.amountJpy, idempotencyKey: task.id })}><ShieldCheck size={17} />授權方案 {quote.id} · 換 ¥{yen(quote.amountJpy)} · 扣 NT${twd(quote.totalTwdMinor)}</button></div>
            <p className="authorization-footnote"><Clock3 size={13} />有效至 {localTime(task.expiresAt)}（台北） · 模擬交易，不會移動真實資金</p></>
            : <div className={`task-outcome ${done ? "success" : ""}`}>{done ? <Check size={18} /> : <ShieldCheck size={18} />}<span>{done ? "任務已完成；相同授權重送不會重複扣款。" : "已拒絕授權，這次方案未移動任何資金。"}</span></div>}
        </section>}
        {supported && <section className="panel fx-preparation" aria-label="外幣與現金準備"><div className="panel-top"><span className="section-label">外幣已備妥，也要安排實體現金。</span><span className="soft-pill">Mock FX</span></div>
          <div className="cash-stats"><div><span>日圓外幣帳戶</span><strong>¥{yen(wallet.jpyAccount)}</strong></div><div><span>實體日圓現金</span><strong>¥{yen(wallet.jpy)}</strong></div><div><span>實體現金缺口</span><strong>¥{yen(physicalGap)}</strong></div></div>
          <p className="panel-footnote">外幣帳戶不等於實體現金，也未連接刷卡扣款。領鈔僅示範帳戶轉現金，費用 NT$0，不增加消費支出，非銀行實際服務或費率。</p>
          {withdrawJpy > 0 && <button className="button secondary" disabled={busy} onClick={() => void act({ action: "withdraw-cash", amountJpy: withdrawJpy })}><ShieldCheck size={16} />授權模擬領鈔 ¥{yen(withdrawJpy)}</button>}
        </section>}
        {receipt && <Receipt receipt={receipt} />}
        {!awaiting && <Link className="button secondary" href="/money-lens">記錄下一筆消費</Link>}
      </div>
      <div className="autopilot-aside">
        <section className="panel activity-panel"><div className="panel-top"><span className="section-label">Agent 任務紀錄</span><span className="activity-count">{task.events.length}</span></div>
          <ol className="activity-list">{task.events.map((event, index) => <li key={event.title} className={index === task.events.length - 1 ? "current" : ""}>
            <span className="activity-dot">{awaiting && index === task.events.length - 1 ? <Clock3 size={12} /> : <Check size={12} />}</span>
            <strong>{event.title}</strong><p>{event.detail}</p><time dateTime={event.at}>{localTime(event.at)} · 台北</time>
          </li>)}</ol>
        </section>
      </div>
    </div>
  </>;
}
