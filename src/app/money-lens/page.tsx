"use client";

import { useState } from "react";
import Link from "next/link";
import { Aperture, Banknote, Check, CircleAlert, CreditCard, ShoppingBag } from "lucide-react";
import { useDemo } from "@/components/demo";
import { PageHeading } from "@/components/shell";
import { comparePayments, dailyAllowance, fxToTwdMinor, paymentCost } from "@/domain/finance";
import { money, useUnit } from "@/components/unit";
import { CURRENCIES, fxMoney, marketOf, type Currency } from "@/domain/destinations";
import { rate, today, twd } from "@/domain/format";
import type { PaymentMethod } from "@/domain/types";

export default function MoneyLensPage() {
  const { state, busy, act } = useDemo();
  const unit = useUnit();
  // One field per way of entering: a price tag in the trip currency, or an amount in TWD.
  const [prices, setPrices] = useState({ fx: "4800", twd: "1000" });
  const price = prices[unit], setPrice = (value: string) => setPrices({ ...prices, [unit]: value });
  const [title, setTitle] = useState("旅途小物");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [needId, setNeedId] = useState("");
  const [preview, setPreview] = useState<Currency>("JPY"); // the currency to convert from while no trip exists
  if (!state) return null;
  const { mission, wallet } = state;
  const heading = <PageHeading art="skyline" eyebrow="A CLEARER LOOK BEFORE YOU BUY." title="消費評估" />;

  const currency = mission?.currency ?? preview, cur = CURRENCIES[currency], local = fxMoney(currency);
  const rateE5 = (mission ? state.market : marketOf(state.board, currency)).spotSellE5;
  const fxm = money(unit, currency, rateE5);
  // The amount everything else works with is always in the trip currency.
  const amount = unit === "twd" ? Math.round(Number(price) * 100_000 / rateE5) : Number(price);
  const valid = /^\d+$/.test(price) && amount > 0 && amount <= 100_000_000;
  // Without a trip the page is a plain calculator: what it costs in TWD and which way of paying costs less.
  const openNeeds = mission?.cashNeeds.filter(need => need.amount > need.settledFx) ?? [];
  const cashNeedId = openNeeds.find(need => need.id === needId)?.id ?? null;
  const costs = (["cash", "card"] as const).map(option => ({ method: option, ...paymentCost(amount, option, rateE5), issue: null, gapAfterFx: 0 }));
  const comparison = !valid ? null : mission ? comparePayments(amount, mission, wallet, cashNeedId, rateE5)
    : { options: costs, recommendedMethod: costs.toSorted((a, b) => a.estimatedNetTwdMinor - b.estimatedNetTwdMinor)[0].method };
  const selected = comparison?.options.find(option => option.method === method);
  const allowance = mission && dailyAllowance(mission, wallet, rateE5, today());
  const share = selected && allowance?.perDayTwdMinor ? selected.chargedTwdMinor / allowance.perDayTwdMinor * 100 : null;
  const latest = state.transactions.findLast(item => item.kind === "purchase");
  const canRecord = !!mission && !!selected && !selected.issue && !!title.trim();

  // Enter in any field records the purchase, same as the button.
  async function record(event: React.FormEvent) {
    event.preventDefault();
    if (canRecord && await act({ action: "purchase", title: title.trim(), amountFx: amount, method, cashNeedId })) setPrice("");
  }

  return <>
    {heading}
    {latest && <div className="purchase-success" role="status"><Check size={20} /><div><strong>已入帳 · {latest.title}</strong><p>{fxm(latest.amountFx)} · {latest.method === "cash" ? `${cur.name}現金` : "信用卡"}</p></div><Link href="/autopilot" className="text-link">看資金建議</Link></div>}
    <div className="lens-grid">
      <form id="purchase" className="panel lens-input-panel" onSubmit={record}>
        <div className="panel-top"><span className="section-label"><Aperture size={19} />商品價格</span>{mission ? <span className="muted-label">{unit === "twd" ? `TWD → ${currency}` : `${currency} → TWD`}</span>
          : <select className="currency-select" aria-label="幣別" value={preview} onChange={event => { const next = event.target.value as Currency; setPreview(next); setPrices({ ...prices, fx: String(CURRENCIES[next].quick[1]) }); }}>
            {(Object.keys(CURRENCIES) as Currency[]).map(code => <option key={code} value={code}>{CURRENCIES[code].name} {code}</option>)}</select>}</div>
        <label htmlFor="jpy-price" className="input-label">{unit === "twd" ? "台幣金額" : `${cur.name}標價`}</label>
        <div className={`price-input ${valid || !price ? "" : "invalid"}`}><span>{unit === "twd" ? "NT$" : cur.symbol}</span><input id="jpy-price" inputMode="numeric" autoComplete="off" maxLength={9} value={price} onChange={event => setPrice(event.target.value)} aria-invalid={!valid && !!price} /><span>{unit === "twd" ? "TWD" : currency}</span></div>
        {!valid && !!price && <p className="input-error">請輸入整數金額。</p>}
        <div className="quick-prices">{(unit === "twd" ? [300, 1_000, 3_000] : cur.quick).map(value => <button key={value} type="button" className={price === String(value) ? "selected" : ""} onClick={() => setPrice(String(value))}>{unit === "twd" ? `NT$${twd(value * 100)}` : local(value)}</button>)}</div>
        {mission && <><label className="input-label" htmlFor="purchase-title">買什麼</label><input id="purchase-title" className="text-input" maxLength={60} value={title} onChange={event => setTitle(event.target.value)} />
        <label className="input-label" htmlFor="purchase-allocation">算在哪</label>
        <select id="purchase-allocation" className="text-input" value={cashNeedId ?? ""} onChange={event => setNeedId(event.target.value)}><option value="">額外消費</option>
          {openNeeds.map(need => <option key={need.id} value={need.id}>Day {need.day} 的現金預算 · 尚餘 {fxm(need.amount - need.settledFx)}</option>)}</select></>}
      </form>
      <div className="lens-results">
        <section className="panel conversion-panel" aria-live="polite" aria-atomic="true"><p className="number-label">{unit === "twd" ? `約合${cur.name}` : "約合台幣"}</p>
          <div className="hero-number"><span>{unit === "twd" ? cur.symbol : "NT$"}</span>{!valid ? "—" : unit === "twd" ? local(amount).slice(cur.symbol.length) : twd(fxToTwdMinor(amount, rateE5))}</div><p className="number-note">匯率 {rate(rateE5)}</p>
          {allowance ? <><div className="lens-budget"><span className="section-label">佔今天可花的多少</span>
            <div className="impact-number"><strong>{share === null ? "—" : `${share.toFixed(0)}%`}</strong><span>平均每天可花 NT${twd(allowance.perDayTwdMinor)}（還有 {allowance.daysLeft} 天）</span></div>
            <div className="impact-track"><span style={{ width: `${Math.min(100, share ?? 0)}%` }} className={share !== null && share > 100 ? "over" : ""} /></div>
            <dl className="detail-list"><div><dt>現在還能花</dt><dd>NT${twd(allowance.leftTwdMinor)}</dd></div>
              <div><dt>買了之後</dt><dd>{selected ? `NT$${twd(allowance.leftTwdMinor - selected.chargedTwdMinor)}` : "—"}</dd></div></dl>
          </div>
          {selected && <div className={`lens-advice ${selected.issue || selected.gapAfterFx ? "caution" : ""}`}><CircleAlert size={18} /><p>{selected.issue ?? (selected.gapAfterFx ? `付得起，但行程現金會差 ${fxm(selected.gapAfterFx)}。` : "付得起，行程現金也夠。")}</p></div>}</>
            : <p className="panel-footnote"><Link href="/home" className="text-link">建立旅程</Link>後，可以對照每天的預算並記錄消費。</p>}
        </section>
        {comparison && <section className="panel payment-comparison" aria-label="模擬支付方式比較">
          <div className="panel-top"><span className="section-label">怎麼付</span></div>
          <fieldset className="payment-options" disabled={busy}><legend className="sr-only">選擇支付方式</legend>
            {comparison.options.map(option => <label key={option.method} className={`payment-option ${method === option.method ? "selected" : ""}`}>
              <div className="payment-option-heading"><input type="radio" name="payment-method" checked={method === option.method} onChange={() => setMethod(option.method)} />
                {option.method === "cash" ? <Banknote size={18} /> : <CreditCard size={18} />}<strong>{option.method === "cash" ? `${cur.name}現金` : "信用卡"}</strong>
                {comparison.recommendedMethod === option.method && <span className="recommended">建議</span>}</div>
              <dl className="quote-details"><div><dt>實付</dt><dd>NT${twd(option.chargedTwdMinor)}</dd></div><div><dt>手續費</dt><dd>NT${twd(option.feeTwdMinor)}</dd></div>
                <div><dt>預估回饋</dt><dd>NT${twd(option.estimatedRewardTwdMinor)}</dd></div>
                {mission && <div><dt>行程現金還差</dt><dd>{option.issue ? "—" : `${fxm(option.gapAfterFx)}`}</dd></div>}</dl>
              {mission && <span className={`payment-eligibility ${option.issue ? "text-amber" : "text-green"}`}>{option.issue ?? "可以付"}</span>}
            </label>)}
          </fieldset>
          <p className="payment-terms">卡片手續費 1.5%；回饋以華南超鑽現金回饋卡國外 2% 計，不入帳。</p>
        </section>}
        {mission && <button className="button primary full-width purchase-button" type="submit" form="purchase" disabled={busy || !canRecord}>
          <ShoppingBag size={17} />{canRecord ? `確認入帳 · ${method === "cash" ? `${fxm(amount)} 現金` : `卡片 NT$${twd(selected.chargedTwdMinor)}`}` : "記錄這筆消費"}</button>}
      </div>
    </div>
  </>;
}
