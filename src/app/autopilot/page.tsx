"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CheckCheck, Clock3, Equal, ShieldCheck, Sparkles, X } from "lucide-react";
import { REFRESH_SECONDS, useDemo } from "@/components/demo";
import { Receipt } from "@/components/receipt";
import { NeedsMission, PageHeading, rateNote } from "@/components/shell";
import { money, useUnit } from "@/components/unit";
import { CURRENCIES, DESTINATIONS } from "@/domain/destinations";
import { cashGap, cashOutFeeTwdMinor, FX } from "@/domain/finance";
import { localTime, rate, twd } from "@/domain/format";
import { SOURCES } from "@/domain/sources";

export default function AutopilotPage() {
  const { state, busy, act } = useDemo();
  const [choice, setChoice] = useState<"A" | "B" | null>(null);
  const unit = useUnit();
  if (!state) return null;
  const { task, wallet, mission } = state;
  const heading = <PageHeading art="flight" eyebrow="PROACTIVE BY DESIGN. APPROVED BY YOU." title="換匯" />;
  if (!mission || !task) return <>{heading}<NeedsMission /></>;

  const supported = mission.dailyCash !== null;
  const cur = CURRENCIES[mission.currency], fxm = money(unit, mission.currency, state.market.spotSellE5), place = DESTINATIONS[mission.country];
  const awaiting = task.status === "awaiting_authorization";
  const done = task.status === "completed" || task.status === "monitoring";
  const receipt = task.status === "completed" ? state.transactions.findLast(item => item.kind === "exchange") : undefined;
  const selectedId = receipt?.quoteId ?? choice ?? task.recommendedQuoteId;
  const quote = task.quotes.find(item => item.id === selectedId);
  const best = task.quotes.find(item => item.id === task.recommendedQuoteId);
  const physicalGap = cashGap(mission, wallet);
  const withdrawFx = Math.min(physicalGap, wallet.fxAccount);
  const withdrawFee = cashOutFeeTwdMinor(withdrawFx, state.market);
  const saving = task.quotes.length ? Math.max(...task.quotes.map(item => item.totalTwdMinor)) - Math.min(...task.quotes.map(item => item.totalTwdMinor)) : 0;
  const banner = !supported ? { pill: "待估算", title: "還沒設定每日現金，所以沒有換匯建議。" }
    : task.status === "completed" ? { pill: "已完成", title: receipt?.delivery === "cash" ? `換匯完成，${cur.name}現鈔已領出。` : `換匯完成，${cur.name}在外幣帳戶裡。` }
    : task.status === "monitoring" ? { pill: "持續留意", title: `${cur.name}夠用，暫時不用換。` }
    : task.status === "rejected" ? { pill: "已拒絕", title: "這次沒有換匯，資金維持原樣。" }
    : { pill: "等待授權", title: `還差 ${fxm(task.gapFx)}，方案準備好了。` };

  return <>
    {heading}
    <div className={`autopilot-banner ${supported && done ? "complete" : task.status === "rejected" ? "rejected" : ""}`}>
      <span className="autopilot-symbol">{done ? <CheckCheck size={29} /> : task.status === "rejected" ? <ShieldCheck size={29} /> : <Sparkles size={29} />}</span>
      <div><span className="eyebrow">CASH READINESS AGENT</span><h2>{banner.title}</h2></div>
      <span className={`status-pill ${supported && done ? "success" : task.status === "rejected" ? "neutral" : "warning"}`}>{banner.pill}</span>
    </div>
    <div className="autopilot-grid">
      <div className="autopilot-main">
        <section className="panel gap-analysis"><div className="panel-top"><span className="section-label">為什麼是這個數字</span></div>
          {supported ? <div className="gap-equation"><div><span>行程現金需求</span><strong>{fxm(task.requiredFx)}</strong></div><span className="equation-symbol">−</span>
            <div><span>手上的{cur.name}</span><strong>{fxm(task.heldFx)}</strong></div><Equal size={18} className="equation-symbol" />
            <div className="gap-result"><span>還要換</span><strong>{fxm(task.gapFx)}</strong></div></div>
            : <p className="panel-footnote">尚未估算，不代表費用為零。</p>}
          {place.note && <p className="panel-footnote">{place.note}</p>}
          <details><summary className="text-link">每日估算明細</summary><div className="needs-list">{mission.cashNeeds.map(need => <div key={need.id}><span className="need-day">DAY {need.day}</span><span>{need.label}</span><strong>{fxm(need.amount - need.settledFx)}</strong></div>)}</div></details>
        </section>
        {best && <section className="panel quotes-panel">
          <div className="panel-top"><span className="section-label">換 {fxm(task.gapFx)}，哪個划算？</span><a className="muted-label" href={SOURCES.fxFees.url} target="_blank" rel="noreferrer">華南收費標準</a></div>
          <fieldset className="quote-grid" disabled={!awaiting || busy}><legend className="sr-only">選擇模擬換匯方案</legend>{task.quotes.map(item => <label key={item.id} className={`quote-card ${selectedId === item.id ? "selected" : ""}`}>
            <div className="quote-card-top"><span className="quote-name"><input type="radio" name="quote" checked={selectedId === item.id} onChange={() => setChoice(item.id)} />方案 {item.id}</span>{item.id === best.id && <span className="recommended"><Sparkles size={12} />推薦</span>}</div>
            <p className="quote-rate">{rate(item.rateE5)}<span>TWD / {mission.currency} · {item.basis}</span></p>
            <dl className="quote-details"><div><dt>現在扣款</dt><dd>NT${twd(item.principalTwdMinor)}</dd></div>
              <div><dt>{item.delivery === "account" ? "之後領現鈔的匯差" : "領鈔手續費"}</dt><dd>NT${twd(item.cashOutFeeTwdMinor)}</dd></div></dl>
            <div className="quote-total"><span>拿到現鈔共</span><strong>NT${twd(item.totalTwdMinor)}</strong></div>
            <p className="quote-delivery">{item.delivery === "account" ? "先入外幣帳戶，要用再領" : cur.atm ? `直接領${cur.name}現鈔` : "各分行庫存不一，先電洽"}</p>
          </label>)}</fieldset>
          <div className="recommendation-note"><Sparkles size={18} /><p><strong>{task.quotes.length < 2 ? `${cur.name}只有現鈔牌價。` : saving < 100 ? "兩個方案總成本相同。" : `方案 ${best.id} 省 NT$${twd(saving)}。`}</strong>
            {task.quotes.length < 2 ? "不能線上結購，只能臨櫃買現鈔。" : saving < 100 ? "直接領現鈔少一個步驟。" : best.delivery === "account" ? "線上結購的匯率較好。" : `金額小時，領鈔匯差的最低收費 NT$${twd(FX.cashOutMinFeeTwdMinor)} 讓線上結購較貴。`}</p></div>
          {cur.atm && FX.atmDailyLimitTwdMinor < Math.max(...task.quotes.map(item => item.totalTwdMinor)) && <p className="panel-footnote">外幣 ATM 每日上限等值 NT${twd(FX.atmDailyLimitTwdMinor)}，超過要分天領。</p>}
          {awaiting && quote ? <><div className="authorization-actions">
            <button className="button secondary" disabled={busy} onClick={() => void act({ action: "reject" })}><X size={16} />先不換</button>
            <button className="button primary" disabled={busy} onClick={() => void act({ action: "authorize", quoteId: quote.id, amountFx: quote.amountFx, idempotencyKey: task.id })}><ShieldCheck size={17} />授權方案 {quote.id} · 扣 NT${twd(quote.principalTwdMinor)}</button></div>
            <p className="authorization-footnote"><Clock3 size={13} />{localTime(task.events[0].at)} 報價 · {rateNote(state.market)} · 每 {REFRESH_SECONDS} 秒同步，匯率一變就重新報價</p></>
            : <div className={`task-outcome ${done ? "success" : ""}`}>{done ? <Check size={18} /> : <ShieldCheck size={18} />}<span>{done ? "已完成換匯。" : "沒有換匯，資金未變動。"}</span></div>}
        </section>}
        {supported && <section className="panel fx-preparation" aria-label="外幣與現金準備"><div className="panel-top"><span className="section-label">要帶現金嗎？</span></div>
          <div className="cash-stats"><div><span>外幣帳戶</span><strong>{fxm(wallet.fxAccount)}</strong></div><div><span>手上現金</span><strong>{fxm(wallet.cash)}</strong></div><div><span>現金還差</span><strong>{fxm(physicalGap)}</strong></div></div>
          {withdrawFx > 0 && <button className="button secondary" disabled={busy} onClick={() => void act({ action: "withdraw-cash", amountFx: withdrawFx, feeTwdMinor: withdrawFee })}><ShieldCheck size={16} />領出 {fxm(withdrawFx)} 現鈔 · 匯差 NT${twd(withdrawFee)}</button>}
        </section>}
        {receipt && <Receipt receipt={receipt} currency={mission.currency} />}
        {!awaiting && <Link className="button secondary" href="/money-lens">記錄下一筆消費</Link>}
      </div>
      <div className="autopilot-aside">
        <section className="panel activity-panel"><div className="panel-top"><span className="section-label">Flow 做了什麼</span><span className="activity-count">{task.events.length}</span></div>
          <ol className="activity-list">{task.events.map((event, index) => <li key={event.title} className={index === task.events.length - 1 ? "current" : ""}>
            <span className="activity-dot">{awaiting && index === task.events.length - 1 ? <Clock3 size={12} /> : <Check size={12} />}</span>
            <strong>{event.title}</strong><p>{event.detail}</p><time dateTime={event.at}>{localTime(event.at)} · 台北</time>
          </li>)}</ol>
        </section>
      </div>
    </div>
  </>;
}
