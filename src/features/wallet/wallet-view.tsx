"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, CircleCheck, CreditCard, LockKeyhole, ShieldCheck, ShoppingBag } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { LoadingPanel, PageHeading, Reveal } from "@/components/ui";
import { budgetSummary, cashGap, remainingCashNeeds } from "@/domain/finance";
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
        <div className="currency-footer"><span>JPY · 模擬實體現金</span><span>{trip.planningMode === "spontaneous" && !trip.dayPlan ? "活動尚未決定，現金需求待估算" : cashGap(trip, wallet) === 0 ? <><CircleCheck size={14} />{trip.planningMode === "spontaneous" ? "已知活動現金已備妥" : "後續需求已備妥"}</> : `待支應需求 ¥${yen(remainingCashNeeds(trip))}`}</span></div>
      </Reveal>
    </div>
    <section className="fx-account-strip" aria-label="日圓外幣帳戶"><div><h2>日圓外幣帳戶 · 模擬</h2><p>帳戶餘額與上方實體現金分開。沒有連接信用卡直接扣款；需要現金時須另行模擬領鈔。</p></div><strong>¥{yen(wallet.jpyAccount ?? 0)} <small>JPY</small></strong></section>
    <Reveal className="reserve-strip" delay={0.1}><span className="round-icon"><LockKeyhole size={20} /></span><div><strong>為安心，保留一份餘裕。</strong><p>{trip.budgetTwdMinor === null ? "緊急預備金已從可用資金排除，模擬換匯不會動用。" : "緊急預備金包含於剩餘預算，模擬換匯不會動用。"}</p></div><strong className="reserve-amount">NT${twd(wallet.reserveTwdMinor)}</strong></Reveal>
    <div className="wallet-detail-grid">
      <Reveal className="panel transactions-panel" delay={0.14}>
        <div className="panel-top"><span className="section-label">模擬交易紀錄</span><span className="muted-label">{state.transactions.length} 筆紀錄</span></div>
        <div className="transaction-list">{[...state.transactions].reverse().map(transaction => <div className="transaction-row" key={transaction.id}>
          <span className={`transaction-icon ${transaction.kind === "exchange" ? "exchange" : ""}`}>{transaction.kind === "exchange" ? <ArrowLeftRight size={19} /> : transaction.kind === "purchase" ? <ShoppingBag size={19} /> : <ArrowDownLeft size={19} />}</span>
          <div className="transaction-description"><strong>{transaction.kind === "exchange" ? `台幣 → 日圓 · ${transaction.delivery === "jpy-account" ? "外幣帳戶" : "現金錢包"} · 模擬換匯` : transaction.title}</strong><span>{localTime(transaction.at)} · {transaction.kind === "exchange" ? transaction.source === "scenario" ? "情境預載・模擬換匯" : "模擬交易" : transaction.kind === "purchase" ? `${transaction.allocation === "extra" ? "額外消費" : "原定消費"}・${transaction.method === "cash" ? "日圓現金" : "模擬卡片即時結算"}` : transaction.kind === "cash-transfer" ? "模擬資產轉移・不增加消費支出" : "模擬既有支出"}{state.bankingJourney.mission && transaction.missionId !== state.bankingJourney.mission.id ? "・本 Mission 以外歷史" : ""}</span></div>
          <div className="transaction-amount">{transaction.kind === "cash-transfer" ? <><strong className="text-green">¥{yen(transaction.amountJpy)}</strong><span>帳戶 − / 現金 ＋ · 費用 0</span></> : transaction.kind === "exchange" ? <><strong className="text-green">+¥{yen(transaction.amountJpy)}</strong><span>−NT${twd(transaction.totalTwdMinor)} · 費用 {twd(transaction.feeTwdMinor)}</span></> : transaction.kind === "purchase" ? <><strong>{transaction.method === "cash" ? `−¥${yen(transaction.amountJpy)}` : `−NT$${twd(transaction.spentTwdMinor)}`}</strong><span>支出 NT${twd(transaction.spentTwdMinor)}</span>{transaction.estimatedRewardTwdMinor > 0 && <span>預估回饋 {twd(transaction.estimatedRewardTwdMinor)} · 未入帳</span>}</> : <><strong>−NT${twd(transaction.spentTwdMinor)}</strong><span>已計入旅遊支出</span></>}</div>
        </div>)}</div>
        <p className="panel-footnote">{state.bankingJourney.mission ? "本 Mission 僅計入已完成機票一次及建立後的支出；其他展示歷史保留查閱，不計入此旅程。機票已包含在展示期初帳戶餘額，不再次扣款。" : "初始已支出 NT$10,000，以上歷史支出已包含於初始餘額。"}</p>
      </Reveal>
      <Reveal className="panel allocation-panel" delay={0.18}><span className="section-label">{trip.budgetTwdMinor === null ? "未設預算，先看可用資金。" : "預算與資金，分開看。"}</span>
        <dl className="detail-list">{budget.remainingTwdMinor !== null && budget.spendableTwdMinor !== null ? <><div><dt>剩餘消費預算 · 含預備金</dt><dd>NT${twd(budget.remainingTwdMinor)}</dd></div><div><dt>可消費預算 · 扣除預備金</dt><dd>NT${twd(budget.spendableTwdMinor)}</dd></div></> : <><div><dt>可用資金 · 含日圓估值</dt><dd>NT${twd(budget.availableFundsTwdMinor)}</dd></div><div><dt>消費上限</dt><dd>尚未設定</dd></div></>}<div><dt>可動用台幣 · 扣除預備金</dt><dd>NT${twd(budget.liquidTwdMinor)}</dd></div></dl>
        <p className="accounting-note"><ShieldCheck size={18} />換匯本金只改變資產幣別；手續費才列為旅遊支出。</p>
        <p className="panel-footnote">{state.bankingJourney.mission ? "期初帳戶為已完成機票後的 Mock 資產；預算是獨立消費上限。日圓資產以 0.220 展示估值，外幣帳戶未連接刷卡。" : trip.budgetTwdMinor === null ? "日圓使用展示匯率 0.220 折算。可用資金是幣別資產估值，不代表你設定了旅遊預算。" : "初始台幣 NT$19,560 ＋ 日圓 ¥2,000（展示匯率 0.220），對應 NT$20,000 初始剩餘預算。比較方案 B 的匯差不另列旅遊消費。"}</p>
        <Link href="/autopilot" className="button secondary full-width">查看資金任務</Link>
      </Reveal>
    </div>
    {receipt && <Reveal className="wallet-receipt"><Receipt receipt={receipt} /></Reveal>}
  </>;
}
