"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, CircleCheck, CreditCard, LockKeyhole, ShieldCheck, ShoppingBag, Trash2 } from "lucide-react";
import { useDemo } from "@/components/demo";
import { Receipt } from "@/components/receipt";
import { PageHeading } from "@/components/shell";
import { budgetSummary, cashGap } from "@/domain/finance";
import { money, moneyParts, useUnit } from "@/components/unit";
import { CURRENCIES } from "@/domain/destinations";
import { localTime, rate, twd } from "@/domain/format";
import type { Transaction } from "@/domain/types";

function describe(t: Transaction, fxm: (amount: number) => string, name: string) {
  switch (t.kind) {
    case "exchange": return { icon: <ArrowLeftRight size={19} />, title: `台幣 → ${name} · ${t.delivery === "account" ? "外幣帳戶" : "現鈔"}`, note: t.basis,
      amount: `+${fxm(t.amountFx)}`, detail: `−NT$${twd(t.principalTwdMinor)}` };
    case "cash-transfer": return { icon: <ArrowDownLeft size={19} />, title: t.title, note: "領鈔",
      amount: `${fxm(t.amountFx)}`, detail: `帳戶 → 現鈔 · 匯差 NT$${twd(t.feeTwdMinor)}` };
    case "purchase": return { icon: <ShoppingBag size={19} />, title: t.title, note: `${t.planned ? "行程內" : "額外消費"}・${t.method === "cash" ? `${name}現金` : "華南信用卡"}`,
      amount: t.method === "cash" ? `−${fxm(t.amountFx)}` : `−NT$${twd(t.spentTwdMinor)}`,
      detail: `支出 NT$${twd(t.spentTwdMinor)}${t.estimatedRewardTwdMinor ? ` · 預估回饋 ${twd(t.estimatedRewardTwdMinor)} 未入帳` : ""}` };
    case "expense": return { icon: <ArrowDownLeft size={19} />, title: t.title, note: t.onCard ? "華南信用卡" : "已入帳",
      amount: `NT$${twd(t.spentTwdMinor)}`, detail: "已計入旅遊支出" };
    case "sample": return { icon: <CreditCard size={19} />, title: t.title, note: "華南信用卡 · 範例，不計入旅程",
      amount: `NT$${twd(t.amountTwdMinor)}`, detail: "一般消費" };
    case "insurance": return { icon: <ShieldCheck size={19} />, title: t.title, note: t.source === "hnic" ? "模擬投保" : "使用者聲明，未驗證",
      amount: t.spentTwdMinor ? `−NT$${twd(t.spentTwdMinor)}` : "—", detail: t.spentTwdMinor ? "已計入旅遊支出" : "未在此付款" };
  }
}

export default function WalletPage() {
  const { state, busy, act } = useDemo();
  const unit = useUnit();
  if (!state) return null;
  const { wallet, mission } = state;
  const budget = budgetSummary(mission ?? { budgetTwdMinor: null, spentTwdMinor: 0 }, wallet, state.market.spotSellE5);
  const receipt = state.transactions.findLast(item => item.kind === "exchange");
  const cur = CURRENCIES[wallet.currency], fxm = money(unit, wallet.currency, state.market.spotSellE5);
  const [cashPrefix, cashDigits] = moneyParts(unit, wallet.currency, state.market.spotSellE5)(wallet.cash);
  const samples = state.transactions.filter(item => item.kind === "sample").length;
  return <>
    <PageHeading art="skyline" eyebrow="EVERY CURRENCY. ONE CLEAR PICTURE." title="錢包" />
    <div className="wallet-grid">
      <div className="currency-card twd-card"><div className="panel-top"><span className="currency-tag">TW</span><CreditCard size={25} strokeWidth={1.4} /></div>
        <span className="currency-name">台幣資金 <small>NEW TAIWAN DOLLAR</small></span><div className="wallet-number"><span>NT$</span>{twd(wallet.twdMinor)}</div>
        <div className="currency-footer"><span>TWD</span><span>含預備金 NT${twd(wallet.reserveTwdMinor)}</span></div>
      </div>
      <div className="currency-card jpy-card"><div className="panel-top"><span className="currency-tag">{wallet.currency}</span><span className="soft-pill">現鈔</span></div>
        <span className="currency-name">{cur.name}錢包 <small>{wallet.currency}</small></span><div className="wallet-number"><span>{cashPrefix}</span>{cashDigits}</div>
        <div className="currency-footer"><span>{wallet.currency} · 現金</span><span>{!mission ? "" : cashGap(mission, wallet) ? `還差 ${fxm(cashGap(mission, wallet))}` : <><CircleCheck size={14} />夠用</>}</span></div>
      </div>
    </div>
    <section className="fx-account-strip" aria-label={`${cur.name}外幣帳戶`}><div><h2>{cur.name}外幣帳戶</h2><p>不是現金；要用現金到「換匯」領出。</p></div><strong>{fxm(wallet.fxAccount)} <small>{wallet.currency}</small></strong></section>
    <div className="reserve-strip"><span className="round-icon"><LockKeyhole size={20} /></span><div><strong>緊急預備金</strong><p>換匯與消費都不會動用。</p></div><strong className="reserve-amount">NT${twd(wallet.reserveTwdMinor)}</strong></div>
    <div className="wallet-detail-grid">
      <section className="panel transactions-panel">
        <div className="panel-top"><span className="section-label">交易紀錄</span>{samples ? <button className="text-link" disabled={busy} onClick={() => void act({ action: "remove-sample", id: null })}>清除 {samples} 筆範例</button>
          : <span className="muted-label">{state.transactions.length} 筆紀錄</span>}</div>
        <div className="transaction-list">{state.transactions.toReversed().map(transaction => { const row = describe(transaction, fxm, cur.name); return <div className="transaction-row" key={transaction.id}>
          <span className={`transaction-icon ${transaction.kind === "exchange" ? "exchange" : ""}`}>{row.icon}</span>
          <div className="transaction-description"><strong>{row.title}</strong><span>{localTime(transaction.at)} · {row.note}</span></div>
          <div className="transaction-amount"><strong>{row.amount}</strong><span>{row.detail}</span></div>
          {transaction.kind === "sample" && <button className="row-delete" disabled={busy} aria-label={`刪除範例紀錄 ${row.title}`} title="刪除這筆範例"
            onClick={() => void act({ action: "remove-sample", id: transaction.id })}><Trash2 size={17} /></button>}
        </div>; })}</div>
        {!state.transactions.length && <p className="panel-footnote">還沒有交易。</p>}
      </section>
      <section className="panel allocation-panel"><span className="section-label">還能花多少</span>
        <dl className="detail-list">{budget.remainingTwdMinor !== null && <>          <div><dt>可消費預算</dt><dd>NT${twd(budget.spendableTwdMinor!)}</dd></div></>}
          <div><dt>可用資金（含{cur.name}）</dt><dd>NT${twd(budget.availableFundsTwdMinor)}</dd></div>
          <div><dt>可動用台幣</dt><dd>NT${twd(budget.liquidTwdMinor)}</dd></div></dl>
        <p className="panel-footnote">都已扣除預備金。{cur.name}以匯率 {rate(state.market.spotSellE5)} 估值。</p>
        <Link href="/autopilot" className="button secondary full-width">去換匯</Link>
      </section>
    </div>
    {receipt && <div className="wallet-receipt"><Receipt receipt={receipt} currency={wallet.currency} /></div>}
  </>;
}
