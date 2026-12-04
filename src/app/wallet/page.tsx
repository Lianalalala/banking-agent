"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, CircleCheck, CreditCard, LockKeyhole, ShieldCheck, ShoppingBag } from "lucide-react";
import { useDemo } from "@/components/demo";
import { Receipt } from "@/components/receipt";
import { PageHeading } from "@/components/shell";
import { budgetSummary, cashGap } from "@/domain/finance";
import { localTime, twd, yen } from "@/domain/format";
import type { Transaction } from "@/domain/types";

function describe(t: Transaction) {
  switch (t.kind) {
    case "exchange": return { icon: <ArrowLeftRight size={19} />, title: "台幣 → 日圓 · 外幣帳戶 · 模擬換匯", note: "模擬交易",
      amount: `+¥${yen(t.amountJpy)}`, detail: `−NT$${twd(t.totalTwdMinor)} · 費用 ${twd(t.feeTwdMinor)}` };
    case "cash-transfer": return { icon: <ArrowDownLeft size={19} />, title: t.title, note: "模擬資產轉移・不增加消費支出",
      amount: `¥${yen(t.amountJpy)}`, detail: "帳戶 − / 現金 ＋ · 費用 0" };
    case "purchase": return { icon: <ShoppingBag size={19} />, title: t.title, note: `${t.planned ? "原定消費" : "額外消費"}・${t.method === "cash" ? "日圓現金" : "模擬卡片即時結算"}`,
      amount: t.method === "cash" ? `−¥${yen(t.amountJpy)}` : `−NT$${twd(t.spentTwdMinor)}`,
      detail: `支出 NT$${twd(t.spentTwdMinor)}${t.estimatedRewardTwdMinor ? ` · 預估回饋 ${twd(t.estimatedRewardTwdMinor)} 未入帳` : ""}` };
    case "expense": return { icon: <ArrowDownLeft size={19} />, title: t.title, note: "已包含於期初餘額，不再次扣款",
      amount: `NT$${twd(t.spentTwdMinor)}`, detail: "已計入旅遊支出" };
  }
}

export default function WalletPage() {
  const { state } = useDemo();
  if (!state) return null;
  const { wallet, mission } = state;
  const budget = budgetSummary(mission ?? { budgetTwdMinor: null, spentTwdMinor: 0 }, wallet);
  const receipt = state.transactions.findLast(item => item.kind === "exchange");
  return <>
    <PageHeading eyebrow="EVERY CURRENCY. ONE CLEAR PICTURE." title="你的旅遊錢包。" description="看清每一份資金，也為旅途留一份安心。"><span className="soft-pill"><ShieldCheck size={15} />Session 獨立模擬資料</span></PageHeading>
    <div className="wallet-grid">
      <div className="currency-card twd-card"><div className="panel-top"><span className="currency-tag">TW</span><CreditCard size={25} strokeWidth={1.4} /></div>
        <span className="currency-name">台幣資金 <small>NEW TAIWAN DOLLAR</small></span><div className="wallet-number"><span>NT$</span>{twd(wallet.twdMinor)}</div>
        <div className="currency-footer"><span>TWD · 模擬帳戶</span><span>含預備金 NT${twd(wallet.reserveTwdMinor)}</span></div>
      </div>
      <div className="currency-card jpy-card"><div className="panel-top"><span className="currency-tag japan"><i /></span><span className="soft-pill">JPY WALLET</span></div>
        <span className="currency-name">日圓錢包 <small>JAPANESE YEN</small></span><div className="wallet-number"><span>¥</span>{yen(wallet.jpy)}</div>
        <div className="currency-footer"><span>JPY · 模擬實體現金</span><span>{!mission ? "尚未建立旅程" : cashGap(mission, wallet) ? `實體現金缺口 ¥${yen(cashGap(mission, wallet))}` : <><CircleCheck size={14} />已知需求已備妥</>}</span></div>
      </div>
    </div>
    <section className="fx-account-strip" aria-label="日圓外幣帳戶"><div><h2>日圓外幣帳戶 · 模擬</h2><p>帳戶餘額與上方實體現金分開，未連接刷卡；需要現金時到 Autopilot 模擬領鈔。</p></div><strong>¥{yen(wallet.jpyAccount)} <small>JPY</small></strong></section>
    <div className="reserve-strip"><span className="round-icon"><LockKeyhole size={20} /></span><div><strong>為安心，保留一份餘裕。</strong><p>緊急預備金已從可用資金與可消費預算排除，模擬換匯與消費都不會動用。</p></div><strong className="reserve-amount">NT${twd(wallet.reserveTwdMinor)}</strong></div>
    <div className="wallet-detail-grid">
      <section className="panel transactions-panel">
        <div className="panel-top"><span className="section-label">模擬交易紀錄</span><span className="muted-label">{state.transactions.length} 筆紀錄</span></div>
        <div className="transaction-list">{state.transactions.toReversed().map(transaction => { const row = describe(transaction); return <div className="transaction-row" key={transaction.id}>
          <span className={`transaction-icon ${transaction.kind === "exchange" ? "exchange" : ""}`}>{row.icon}</span>
          <div className="transaction-description"><strong>{row.title}</strong><span>{localTime(transaction.at)} · {row.note}</span></div>
          <div className="transaction-amount"><strong>{row.amount}</strong><span>{row.detail}</span></div>
        </div>; })}</div>
        {!state.transactions.length && <p className="panel-footnote">尚無交易。到 Journey 模擬收到機票交易，開始這趟旅程。</p>}
      </section>
      <section className="panel allocation-panel"><span className="section-label">{budget.remainingTwdMinor === null ? "未設預算，先看可用資金。" : "預算與資金，分開看。"}</span>
        <dl className="detail-list">{budget.remainingTwdMinor !== null && <><div><dt>剩餘消費預算 · 含預備金</dt><dd>NT${twd(budget.remainingTwdMinor)}</dd></div>
          <div><dt>可消費預算 · 扣除預備金</dt><dd>NT${twd(budget.spendableTwdMinor!)}</dd></div></>}
          <div><dt>可用資金 · 含日圓估值</dt><dd>NT${twd(budget.availableFundsTwdMinor)}</dd></div>
          <div><dt>可動用台幣 · 扣除預備金</dt><dd>NT${twd(budget.liquidTwdMinor)}</dd></div></dl>
        <p className="accounting-note"><ShieldCheck size={18} />換匯本金只改變資產幣別；手續費才列為旅遊支出。</p>
        <p className="panel-footnote">期初帳戶為已完成機票後的 Mock 資產；日圓以展示匯率 0.220 估值。</p>
        <Link href="/autopilot" className="button secondary full-width">查看資金任務</Link>
      </section>
    </div>
    {receipt && <div className="wallet-receipt"><Receipt receipt={receipt} /></div>}
  </>;
}
