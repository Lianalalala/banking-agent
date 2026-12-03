"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, CircleCheck, CreditCard, LockKeyhole, ShieldCheck } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { LoadingPanel, PageHeading, Reveal } from "@/components/ui";
import { budgetSummary } from "@/domain/finance";
import { localTime, twd, yen } from "@/domain/format";
import { Receipt } from "./receipt";

export function WalletView() {
  const { state } = useDemo();
  if (!state) return <LoadingPanel />;
  const { wallet, trip, receipt } = state;
  const budget = budgetSummary(trip, wallet);
  return <>
    <PageHeading eyebrow="EVERY CURRENCY. ONE CLEAR PICTURE." title="你的旅遊錢包。" description="看清每一份資金，也為旅途留一份安心。"><span className="soft-pill"><ShieldCheck size={15} />Session 獨立模擬資料</span></PageHeading>
    <div className="wallet-grid">
      <Reveal className="currency-card twd-card"><div className="panel-top"><span className="currency-tag">TW</span><CreditCard size={25} strokeWidth={1.4} /></div>
        <span className="currency-name">台幣資金 <small>NEW TAIWAN DOLLAR</small></span><div className="wallet-number"><span>NT$</span>{twd(wallet.twdMinor)}</div>
        <div className="currency-footer"><span>TWD · 模擬帳戶</span><span>含預備金 NT${twd(wallet.reserveTwdMinor)}</span></div>
      </Reveal>
      <Reveal className="currency-card jpy-card" delay={0.05}><div className="panel-top"><span className="currency-tag japan"><i /></span><span className="soft-pill">JPY WALLET</span></div>
        <span className="currency-name">日圓錢包 <small>JAPANESE YEN</small></span><div className="wallet-number"><span>¥</span>{yen(wallet.jpy)}</div>
        <div className="currency-footer"><span>JPY · 模擬現金</span><span>{wallet.jpy >= 12000 ? <><CircleCheck size={14} />後續需求已備妥</> : "後續預計需求 ¥12,000"}</span></div>
      </Reveal>
    </div>
    <Reveal className="reserve-strip" delay={0.1}><span className="round-icon"><LockKeyhole size={20} /></span><div><strong>為安心，保留一份餘裕。</strong><p>緊急預備金包含於剩餘預算，模擬換匯不會動用。</p></div><strong className="reserve-amount">NT${twd(wallet.reserveTwdMinor)}</strong></Reveal>
    <div className="wallet-detail-grid">
      <Reveal className="panel transactions-panel" delay={0.14}>
        <div className="panel-top"><span className="section-label">模擬交易紀錄</span><span className="muted-label">{state.transactions.length} 筆紀錄</span></div>
        <div className="transaction-list">{[...state.transactions].reverse().map(transaction => <div className="transaction-row" key={transaction.id}>
          <span className={`transaction-icon ${transaction.kind === "exchange" ? "exchange" : ""}`}>{transaction.kind === "exchange" ? <ArrowLeftRight size={19} /> : <ArrowDownLeft size={19} />}</span>
          <div className="transaction-description"><strong>{transaction.kind === "exchange" ? "台幣 → 日圓 · 模擬換匯" : transaction.title}</strong><span>{localTime(transaction.at)} · 模擬{transaction.kind === "exchange" ? "交易" : "既有支出"}</span></div>
          <div className="transaction-amount">{transaction.kind === "exchange" ? <><strong className="text-green">+¥{yen(transaction.amountJpy)}</strong><span>−NT${twd(transaction.totalTwdMinor)} · 費用 {twd(transaction.feeTwdMinor)}</span></> : <><strong>−NT${twd(transaction.spentTwdMinor)}</strong><span>已計入旅遊支出</span></>}</div>
        </div>)}</div>
        <p className="panel-footnote">初始已支出 NT$10,000，以上歷史支出已包含於初始餘額。</p>
      </Reveal>
      <Reveal className="panel allocation-panel" delay={0.18}><span className="section-label">預算與資金，分開看。</span>
        <dl className="detail-list"><div><dt>剩餘消費預算 · 含預備金</dt><dd>NT${twd(budget.remainingTwdMinor)}</dd></div><div><dt>可消費預算 · 扣除預備金</dt><dd>NT${twd(budget.spendableTwdMinor)}</dd></div><div><dt>可動用台幣 · 扣除預備金</dt><dd>NT${twd(budget.liquidTwdMinor)}</dd></div></dl>
        <p className="accounting-note"><ShieldCheck size={18} />換匯本金只改變資產幣別；只有手續費會減少消費預算。</p>
        <p className="panel-footnote">初始台幣 NT$19,560 ＋ 日圓 ¥2,000（展示匯率 0.220），對應 NT$20,000 剩餘預算。比較方案 B 的匯差不另列旅遊消費。</p>
        <Link href="/autopilot" className="button secondary full-width">查看資金任務</Link>
      </Reveal>
    </div>
    {receipt && <Reveal className="wallet-receipt"><Receipt receipt={receipt} /></Reveal>}
  </>;
}
