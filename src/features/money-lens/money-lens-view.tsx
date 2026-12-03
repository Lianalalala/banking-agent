"use client";

import { useState } from "react";
import Link from "next/link";
import { Aperture, Camera, CircleAlert, CreditCard, ScanLine, ShoppingBag, Sparkles } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { LoadingPanel, PageHeading, Reveal } from "@/components/ui";
import { budgetSummary, previewPurchase } from "@/domain/finance";
import { twd, yen } from "@/domain/format";

export function MoneyLensView() {
  const { state } = useDemo();
  const [price, setPrice] = useState("4800");
  if (!state) return <LoadingPanel />;
  const amount = Number(price);
  const valid = /^\d+$/.test(price) && Number.isSafeInteger(amount) && amount > 0 && amount <= 10_000_000;
  const preview = valid ? previewPurchase(amount, state.trip, state.wallet) : null;
  const budget = budgetSummary(state.trip, state.wallet);
  return <>
    <PageHeading eyebrow="A CLEARER LOOK BEFORE YOU BUY." title="喜歡之前，先看清楚。" description="把日圓標價換成台幣，也看見它在旅程預算裡的位置。"><span className="soft-pill">MANUAL PREVIEW · 手動預覽</span></PageHeading>
    <div className="lens-grid">
      <Reveal className="panel lens-input-panel"><div className="lens-illustration"><div className="lens-frame"><ShoppingBag size={54} strokeWidth={1} /><span className="scan-line" /></div><span className="lens-orbit one" /><span className="lens-orbit two" /><span className="lens-tag">JUST A LITTLE SOMETHING.</span></div>
        <div className="panel-top"><span className="section-label"><Aperture size={19} />商品價格</span><span className="muted-label">JPY → TWD</span></div>
        <label htmlFor="jpy-price" className="input-label">輸入商品的日圓標價</label>
        <div className={`price-input ${price !== "" && !valid ? "invalid" : ""}`}><span>¥</span><input id="jpy-price" type="text" inputMode="numeric" autoComplete="off" maxLength={9} value={price} onChange={event => setPrice(event.target.value)} aria-invalid={!valid} aria-describedby="price-help" /><span>JPY</span></div>
        <p id="price-help" className={price !== "" && !valid ? "input-error" : "input-help"}>{price !== "" && !valid ? "請輸入 1–10,000,000 的日圓整數價格。" : "輸入含稅價格；這是試算，不會產生交易。"}</p>
        <div className="quick-prices">{[1200, 4800, 12800].map(value => <button key={value} className={amount === value ? "selected" : ""} onClick={() => setPrice(String(value))}>¥{yen(value)}</button>)}</div>
        <div className="coming-soon"><Camera size={19} /><div><strong>相機辨識商品價格</strong><span>後續整合 · 本版尚未啟用</span></div><span className="coming-label">SOON</span></div>
      </Reveal>
      <Reveal className="lens-results" delay={0.08}>
        <section className="panel conversion-panel" aria-live="polite" aria-atomic="true"><span className="eyebrow">YOUR PRICE, IN PERSPECTIVE.</span><p className="number-label">約合台幣</p><div className="hero-number"><span>NT$</span>{preview ? twd(preview.twdMinor) : "—"}</div><p className="number-note">展示匯率 0.220 TWD / JPY · 未含支付費用</p>
          <div className="lens-budget"><span className="section-label">對旅遊預算的影響</span><div className="impact-number"><strong>{preview?.sharePercent !== null && preview ? `${preview.sharePercent.toFixed(1)}%` : "—"}</strong><span>佔目前可消費預算</span></div>
            <div className="impact-track"><span style={{ width: `${Math.min(100, preview?.sharePercent ?? 0)}%` }} className={preview?.exceedsBudget ? "over" : ""} /></div>
            <dl className="detail-list"><div><dt>目前可消費預算</dt><dd>NT${twd(budget.spendableTwdMinor)}</dd></div><div><dt>購買後預估可消費預算</dt><dd className={preview?.exceedsBudget ? "text-amber" : ""}>{preview ? `NT$${twd(preview.spendableAfterTwdMinor)}` : "—"}</dd></div></dl>
          </div>
          {preview && <div className={`lens-advice ${preview.exceedsBudget || !preview.enoughJpy ? "caution" : ""}`}><CircleAlert size={18} /><p>{preview.exceedsBudget ? "這筆商品將超出可消費預算；建議重新安排支出，保留緊急預備金。" : !preview.enoughJpy ? "預算可負擔，但日圓現金不足；購買前先確認資金與支付方式。" : "這筆商品在可消費預算內，日圓現金也足夠。預備金保持完整。"}</p></div>}
          {preview && !preview.enoughJpy && <Link className="text-link" href="/autopilot">查看現金缺口方案</Link>}
        </section>
        <section className="panel payment-preview"><span className="round-icon"><CreditCard size={21} /></span><div><h3>每次支付，都有更清楚的選擇。</h3><p>現金、信用卡與海外支付成本比較，將於後續版本提供。</p><span className="muted-label"><ScanLine size={14} />相機與支付比較尚未啟用</span></div></section>
        <p className="lens-disclaimer"><Sparkles size={14} />所有換算由程式計算，並非 AI 模型報價或真實匯率。</p>
      </Reveal>
    </div>
  </>;
}
