"use client";

import { useState } from "react";
import Link from "next/link";
import { Aperture, Camera, Check, CircleAlert, ShoppingBag, Sparkles } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { LoadingPanel, Modal, PageHeading, Reveal } from "@/components/ui";
import { budgetSummary, dailyAllowance, previewPurchase } from "@/domain/finance";
import { comparePayments, paymentCost } from "@/domain/payments";
import { twd, yen } from "@/domain/format";
import type { PaymentMethod, PurchaseCommand } from "@/domain/types";
import { PaymentComparison } from "./payment-comparison";

export function MoneyLensView() {
  const { state, busy, error, act } = useDemo();
  const [price, setPrice] = useState("4800");
  const [title, setTitle] = useState("東京旅途小物");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [allocationId, setAllocationId] = useState("extra");
  const [draft, setDraft] = useState<PurchaseCommand | null>(null);
  if (!state) return <LoadingPanel />;
  const amount = Number(price);
  const valid = /^\d+$/.test(price) && Number.isSafeInteger(amount) && amount > 0 && amount <= 10_000_000;
  const preview = valid ? previewPurchase(amount, state.trip, state.wallet) : null;
  const budget = budgetSummary(state.trip, state.wallet);
  const openNeeds = state.trip.cashNeeds.filter(need => need.day >= state.trip.day && need.jpy > need.settledJpy);
  const selectedNeed = openNeeds.find(need => need.id === allocationId);
  const allocation = selectedNeed ? "planned" : "extra";
  const comparison = valid ? comparePayments(amount, state.trip, state.wallet, allocation, selectedNeed?.id ?? null) : null;
  const selected = comparison?.options.find(option => option.method === method);
  const cost = selected?.chargedTwdMinor;
  const share = cost !== undefined && budget.spendableTwdMinor !== null && budget.spendableTwdMinor > 0 ? cost / budget.spendableTwdMinor * 100 : null;
  const daily = dailyAllowance(state.trip, state.wallet);
  const hasBudget = state.trip.budgetTwdMinor !== null;
  const latestPurchase = state.transactions.filter(item => item.kind === "purchase").at(-1);
  const draftCost = draft ? paymentCost(draft.amountJpy, draft.method) : null;

  function prepare() {
    if (!state || !valid || !selected?.eligible || !title.trim()) return;
    setDraft({ action: "purchase", runId: state.runId, version: state.version, idempotencyKey: crypto.randomUUID(),
      title: title.trim(), amountJpy: amount, currency: "JPY", method, allocation, cashNeedId: selectedNeed?.id ?? null, consent: true });
  }
  async function record() {
    if (draft && await act(draft)) {
      setDraft(null);
      setPrice("");
    }
  }

  return <>
    <PageHeading eyebrow="A CLEARER LOOK BEFORE YOU BUY." title="喜歡之前，先看清楚。" description="看清價格、比較支付，再讓一筆消費接上整段旅程。"><span className="soft-pill">MANUAL INPUT · 模擬消費</span></PageHeading>
    {latestPurchase && <div className="purchase-success" role="status"><Check size={20} /><div><strong>最近一筆模擬消費已入帳 · {latestPurchase.title}</strong><p>¥{yen(latestPurchase.amountJpy)} · {latestPurchase.method === "cash" ? "日圓現金" : "模擬信用卡"} · Agent 已重新分析資金。下方可試算下一筆消費。</p></div><Link href="/autopilot" className="text-link">查看新的資金建議</Link></div>}
    <div className="lens-grid">
      <Reveal className="panel lens-input-panel"><div className="lens-illustration"><div className="lens-frame"><ShoppingBag size={54} strokeWidth={1} /><span className="scan-line" /></div><span className="lens-orbit one" /><span className="lens-orbit two" /><span className="lens-tag">JUST A LITTLE SOMETHING.</span></div>
        <div className="panel-top"><span className="section-label"><Aperture size={19} />商品價格</span><span className="muted-label">JPY → TWD</span></div>
        <label htmlFor="jpy-price" className="input-label">輸入商品的日圓標價</label>
        <div className={`price-input ${price !== "" && !valid ? "invalid" : ""}`}><span>¥</span><input id="jpy-price" type="text" inputMode="numeric" autoComplete="off" maxLength={9} value={price} onChange={event => setPrice(event.target.value)} aria-invalid={!valid} aria-describedby="price-help" /><span>JPY</span></div>
        <p id="price-help" className={price !== "" && !valid ? "input-error" : "input-help"}>{price !== "" && !valid ? "請輸入 1–10,000,000 的日圓整數價格。" : "輸入含稅價格；試算不扣款，需確認後才會模擬入帳。"}</p>
        <div className="quick-prices">{[1200, 4800, 12800].map(value => <button key={value} className={amount === value ? "selected" : ""} onClick={() => setPrice(String(value))}>¥{yen(value)}</button>)}</div>
        <label className="input-label" htmlFor="purchase-title">消費名稱</label><input id="purchase-title" className="text-input" maxLength={60} value={title} onChange={event => setTitle(event.target.value)} />
        <label className="input-label" htmlFor="purchase-allocation">這筆消費原本在行程內嗎？</label>
        <select id="purchase-allocation" className="text-input" value={selectedNeed?.id ?? "extra"} onChange={event => setAllocationId(event.target.value)}><option value="extra">額外消費 · 不扣減原定需求</option>
          {openNeeds.map(need => <option key={need.id} value={need.id}>Day {need.day} · {need.label} · 尚餘 ¥{yen(need.jpy - need.settledJpy)}</option>)}</select>
        <p className="input-help">原定消費入帳時會同步支應對應行程，避免重複預留。額外消費則重新評估未來缺口。</p>
        <div className="coming-soon"><Camera size={19} /><div><strong>相機辨識商品價格</strong><span>後續整合 · 本版尚未啟用</span></div><span className="coming-label">SOON</span></div>
      </Reveal>
      <Reveal className="lens-results" delay={0.08}>
        <section className="panel conversion-panel" aria-live="polite" aria-atomic="true"><span className="eyebrow">YOUR PRICE, IN PERSPECTIVE.</span><p className="number-label">約合台幣 · 商品本金</p><div className="hero-number"><span>NT$</span>{preview ? twd(preview.twdMinor) : "—"}</div><p className="number-note">展示匯率 0.220 TWD / JPY · 支付費用見下方比較</p>
          <div className="lens-budget">{budget.spendableTwdMinor !== null ? <><span className="section-label">對旅遊預算的影響</span><div className="impact-number"><strong>{share === null ? "—" : `${share.toFixed(1)}%`}</strong><span>佔目前可消費預算</span></div>
            <div className="impact-track"><span style={{ width: `${Math.min(100, share ?? 0)}%` }} className={selected && !selected.enoughBudget ? "over" : ""} /></div>
            <dl className="detail-list"><div><dt>目前可消費預算</dt><dd>NT${twd(budget.spendableTwdMinor)}</dd></div><div><dt>購買後預估可消費預算</dt><dd className={selected && !selected.enoughBudget ? "text-amber" : ""}>{cost === undefined ? "—" : `NT$${twd(budget.spendableTwdMinor - cost)}`}</dd></div>{daily.dailyTwdMinor !== null && <div><dt>目前每日額外消費額</dt><dd>NT${twd(daily.dailyTwdMinor)}</dd></div>}</dl></> : <><span className="section-label">對可用資金的影響</span><p className="number-note">尚未設定消費上限，不計算占比。</p><dl className="detail-list"><div><dt>目前可用資金 · 不含預備金</dt><dd>NT${twd(budget.availableFundsTwdMinor)}</dd></div><div><dt>購買後預估可用資金</dt><dd>{cost === undefined ? "—" : `NT$${twd(budget.availableFundsTwdMinor - cost)}`}</dd></div></dl></>}
          </div>
          {selected && <div className={`lens-advice ${!selected.eligible || selected.gapAfterJpy ? "caution" : ""}`}><CircleAlert size={18} /><p>{!comparison?.allocationValid ? "這筆原定消費超過所選行程剩餘金額，請改列額外消費或修正金額。" : !selected.enoughBudget ? hasBudget ? "這筆商品將超出可消費預算；建議重新安排支出，保留緊急預備金。" : "可用資金不足，這筆消費不能動用緊急預備金。" : !selected.securityAllowed ? "模擬海外交易尚未啟用或超過單筆限額，請到 Journey 確認安全設定。" : !selected.enoughFunds ? method === "cash" ? `${hasBudget ? "預算可負擔" : "可用資金可負擔"}，但日圓現金不足；購買前先確認資金與支付方式。` : "可動用台幣不足，無法模擬結算這筆卡片消費。" : selected.gapAfterJpy ? `這筆消費可支付，但已知活動的現金仍差 ¥${yen(selected.gapAfterJpy)}。入帳後 Agent 會重新準備資金方案。` : "這筆消費可支付，已知現金需求仍可支應；尚未決定的活動需另行估算。"}</p></div>}
          {selected && !selected.enoughFunds && method === "cash" && <Link className="text-link" href="/autopilot">查看現金缺口方案</Link>}
        </section>
        {comparison && <PaymentComparison comparison={comparison} selected={method} onSelect={setMethod} disabled={busy} hasBudget={hasBudget} />}
        <button className="button primary full-width purchase-button" disabled={busy || !selected?.eligible || !title.trim()} onClick={prepare}><ShoppingBag size={17} />記錄這筆模擬消費</button>
        <p className="lens-disclaimer"><Sparkles size={14} />金額、費用與建議均由程式計算，非真實匯率或銀行優惠。</p>
      </Reveal>
    </div>
    {draft && draftCost && <Modal title="確認模擬消費入帳" onClose={() => setDraft(null)} busy={busy}>
      <div className="modal-simulation"><CircleAlert size={17} />不涉及真實支付；確認後更新本次旅程資金。</div>
      <dl className="detail-list"><div><dt>商品</dt><dd>{draft.title}</dd></div><div><dt>含稅價格</dt><dd>¥{yen(draft.amountJpy)}</dd></div><div><dt>支付方式</dt><dd>{draft.method === "cash" ? "日圓現金" : "模擬信用卡・台幣即時結算"}</dd></div><div><dt>消費歸屬</dt><dd>{draft.allocation === "planned" ? "原定行程消費" : "額外消費"}</dd></div><div><dt>支付費用</dt><dd>NT${twd(draftCost.feeTwdMinor)}</dd></div><div className="detail-total"><dt>本次計入旅遊支出</dt><dd>NT${twd(draftCost.chargedTwdMinor)}</dd></div></dl>
      <p className="accounting-note">預估回饋不入帳、不增加可用預算。確認後會重新分析行程與現金需求，新的換匯仍須另外授權。</p>
      {error && <p role="alert" className="input-error">{error}</p>}
      <div className="modal-actions"><button className="button secondary" disabled={busy} onClick={() => setDraft(null)}>取消</button><button className="button primary" disabled={busy} onClick={() => void record()}>{busy ? "入帳中…" : "確認消費入帳"}</button></div>
    </Modal>}
  </>;
}
