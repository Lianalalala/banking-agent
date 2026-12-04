"use client";

import { useState } from "react";
import Link from "next/link";
import { Aperture, Banknote, Check, CircleAlert, CreditCard, ShoppingBag, Sparkles } from "lucide-react";
import { useDemo } from "@/components/demo";
import { NeedsMission, PageHeading } from "@/components/shell";
import { budgetSummary, comparePayments, jpyToTwdMinor } from "@/domain/finance";
import { twd, yen } from "@/domain/format";
import type { PaymentMethod } from "@/domain/types";

export default function MoneyLensPage() {
  const { state, busy, act } = useDemo();
  const [price, setPrice] = useState("4800");
  const [title, setTitle] = useState("旅途小物");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [needId, setNeedId] = useState("");
  if (!state) return null;
  const { mission, wallet } = state;
  const heading = <PageHeading eyebrow="A CLEARER LOOK BEFORE YOU BUY." title="喜歡之前，先看清楚。" description="看清價格、比較支付，再讓一筆消費接上整段旅程。"><span className="soft-pill">MANUAL INPUT · 模擬消費</span></PageHeading>;
  if (!mission) return <>{heading}<NeedsMission /></>;

  const amount = Number(price);
  const valid = /^\d+$/.test(price) && amount > 0 && amount <= 10_000_000;
  const openNeeds = mission.cashNeeds.filter(need => need.jpy > need.settledJpy);
  const cashNeedId = openNeeds.find(need => need.id === needId)?.id ?? null;
  const budget = budgetSummary(mission, wallet);
  const comparison = valid ? comparePayments(amount, mission, wallet, cashNeedId) : null;
  const selected = comparison?.options.find(option => option.method === method);
  const share = selected && budget.spendableTwdMinor ? selected.chargedTwdMinor / budget.spendableTwdMinor * 100 : null;
  const latest = state.transactions.findLast(item => item.kind === "purchase");
  const canRecord = !!selected && !selected.issue && !!title.trim();

  return <>
    {heading}
    {latest && <div className="purchase-success" role="status"><Check size={20} /><div><strong>最近一筆模擬消費已入帳 · {latest.title}</strong><p>¥{yen(latest.amountJpy)} · {latest.method === "cash" ? "日圓現金" : "模擬信用卡"} · Agent 已重新分析資金。</p></div><Link href="/autopilot" className="text-link">查看新的資金建議</Link></div>}
    <div className="lens-grid">
      <section className="panel lens-input-panel">
        <div className="panel-top"><span className="section-label"><Aperture size={19} />商品價格</span><span className="muted-label">JPY → TWD</span></div>
        <label htmlFor="jpy-price" className="input-label">輸入商品的日圓標價</label>
        <div className={`price-input ${valid || !price ? "" : "invalid"}`}><span>¥</span><input id="jpy-price" inputMode="numeric" autoComplete="off" maxLength={8} value={price} onChange={event => setPrice(event.target.value)} aria-invalid={!valid && !!price} /><span>JPY</span></div>
        <p className={valid || !price ? "input-help" : "input-error"}>{valid || !price ? "輸入含稅價格；試算不扣款，確認後才會模擬入帳。" : "請輸入 1–10,000,000 的日圓整數價格。"}</p>
        <div className="quick-prices">{[1200, 4800, 12800].map(value => <button key={value} className={amount === value ? "selected" : ""} onClick={() => setPrice(String(value))}>¥{yen(value)}</button>)}</div>
        <label className="input-label" htmlFor="purchase-title">消費名稱</label><input id="purchase-title" className="text-input" maxLength={60} value={title} onChange={event => setTitle(event.target.value)} />
        <label className="input-label" htmlFor="purchase-allocation">這筆消費原本在行程內嗎？</label>
        <select id="purchase-allocation" className="text-input" value={cashNeedId ?? ""} onChange={event => setNeedId(event.target.value)}><option value="">額外消費 · 不扣減原定需求</option>
          {openNeeds.map(need => <option key={need.id} value={need.id}>Day {need.day} · {need.label} · 尚餘 ¥{yen(need.jpy - need.settledJpy)}</option>)}</select>
        <p className="input-help">原定消費入帳時會同步支應對應行程，避免重複預留。額外消費則重新評估未來缺口。</p>
      </section>
      <div className="lens-results">
        <section className="panel conversion-panel" aria-live="polite" aria-atomic="true"><span className="eyebrow">YOUR PRICE, IN PERSPECTIVE.</span><p className="number-label">約合台幣 · 商品本金</p>
          <div className="hero-number"><span>NT$</span>{valid ? twd(jpyToTwdMinor(amount)) : "—"}</div><p className="number-note">展示匯率 0.220 TWD / JPY · 支付費用見下方比較</p>
          <div className="lens-budget">{budget.spendableTwdMinor !== null ? <><span className="section-label">對旅遊預算的影響</span>
            <div className="impact-number"><strong>{share === null ? "—" : `${share.toFixed(1)}%`}</strong><span>佔目前可消費預算</span></div>
            <div className="impact-track"><span style={{ width: `${Math.min(100, share ?? 0)}%` }} className={share !== null && share > 100 ? "over" : ""} /></div></>
            : <><span className="section-label">對可用資金的影響</span><p className="number-note">尚未設定消費上限，不計算占比。</p></>}
            <dl className="detail-list"><div><dt>{budget.spendableTwdMinor !== null ? "目前可消費預算" : "目前可用資金 · 不含預備金"}</dt><dd>NT${twd(budget.spendingLimitTwdMinor)}</dd></div>
              <div><dt>購買後預估</dt><dd>{selected ? `NT$${twd(budget.spendingLimitTwdMinor - selected.chargedTwdMinor)}` : "—"}</dd></div></dl>
          </div>
          {selected && <div className={`lens-advice ${selected.issue || selected.gapAfterJpy ? "caution" : ""}`}><CircleAlert size={18} /><p>{selected.issue ?? (selected.gapAfterJpy ? `這筆消費可支付，但已知行程的現金仍差 ¥${yen(selected.gapAfterJpy)}。入帳後 Agent 會重新準備資金方案。` : "這筆消費可支付，已知現金需求仍可支應。")}</p></div>}
        </section>
        {comparison && <section className="panel payment-comparison" aria-label="模擬支付方式比較">
          <div className="panel-top"><span className="section-label">怎麼付，也先想一步。</span><span className="muted-label">模擬條件</span></div>
          <fieldset className="payment-options" disabled={busy}><legend className="sr-only">選擇支付方式</legend>
            {comparison.options.map(option => <label key={option.method} className={`payment-option ${method === option.method ? "selected" : ""}`}>
              <div className="payment-option-heading"><input type="radio" name="payment-method" checked={method === option.method} onChange={() => setMethod(option.method)} />
                {option.method === "cash" ? <Banknote size={18} /> : <CreditCard size={18} />}<strong>{option.method === "cash" ? "日圓現金" : "模擬信用卡"}</strong>
                {comparison.recommendedMethod === option.method && <span className="recommended">建議</span>}</div>
              <dl className="quote-details"><div><dt>本次旅遊支出</dt><dd>NT${twd(option.chargedTwdMinor)}</dd></div><div><dt>手續費</dt><dd>NT${twd(option.feeTwdMinor)}</dd></div>
                <div><dt>預估回饋 · 未入帳</dt><dd>NT${twd(option.estimatedRewardTwdMinor)}</dd></div>
                <div><dt>支付後現金缺口</dt><dd>{option.issue ? "無法支付" : `¥${yen(option.gapAfterJpy)}`}</dd></div></dl>
              <span className={`payment-eligibility ${option.issue ? "text-amber" : "text-green"}`}>{option.issue ?? "可支付"}</span>
            </label>)}
          </fieldset>
          <p className="payment-terms">純展示條件：匯率 0.220、卡片費用 1.5%、預估回饋 1%。模擬卡片從台幣即時結算；回饋不入帳、不增加可用預算。優先保留後續行程現金，再比較費用。</p>
        </section>}
        <button className="button primary full-width purchase-button" disabled={busy || !canRecord}
          onClick={async () => { if (canRecord && await act({ action: "purchase", title: title.trim(), amountJpy: amount, method, cashNeedId })) setPrice(""); }}>
          <ShoppingBag size={17} />{canRecord ? `確認入帳 · ${method === "cash" ? `¥${yen(amount)} 現金` : `卡片 NT$${twd(selected.chargedTwdMinor)}`}` : "記錄這筆模擬消費"}</button>
        <p className="lens-disclaimer"><Sparkles size={14} />不涉及真實支付。金額、費用與建議均由程式計算，非真實匯率或銀行優惠；新的換匯仍須另外授權。</p>
      </div>
    </div>
  </>;
}
