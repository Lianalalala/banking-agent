"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Fingerprint, Plane, ShieldCheck } from "lucide-react";
import { BudgetGauge } from "@/components/budget-gauge";
import { useDemo } from "@/components/demo";
import { Protection } from "@/components/protection";
import { NeedsMission, PageHeading, rateNote } from "@/components/shell";
import { CURRENCIES } from "@/domain/destinations";
import { budgetSummary, FX, missionDays, TERMS } from "@/domain/finance";
import { twd, yen } from "@/domain/format";
import { financialPassport, fixedCostTwdMinor } from "@/domain/mission";
import { today } from "@/domain/format";
import { CASHLESS_PERCENT, DAILY_CASH_JPY, DAILY_ESSENTIALS_JPY, DAILY_SPEND_JPY, DEFAULT_NIGHTS, PREMIUM_REFERENCE, SOURCES, TAIWAN_LEISURE } from "@/domain/sources";
import type { DemoState, Mission } from "@/domain/types";

const LABELS: Record<string, string> = { Budget: "預算", Exchange: "換匯", Protection: "保障", Security: "海外刷卡" };

function Passport({ state }: { state: DemoState }) {
  const { busy, act } = useDemo();
  const { tasks, score } = financialPassport(state);
  const m = state.mission;
  const daysAway = m && Math.max(0, Math.round((Date.parse(m.departureDate) - Date.parse(today())) / 86_400_000));
  const action = (id: string, done: boolean) => {
    if (id === "Exchange") return <Link href="/autopilot" className="passport-link">{done ? "看紀錄" : "去換匯"}<ArrowUpRight size={13} /></Link>;
    if (id === "Security" && !done) return <button className="passport-link" disabled={busy}
      onClick={() => void act({ action: "configure-security", limitTwdMinor: m!.security.limitTwdMinor })}>一鍵啟用<ArrowUpRight size={13} /></button>;
    return <a href={`#${id.toLowerCase()}`} className="passport-link">{id === "Protection" && !done ? "補齊缺口" : "查看"}<ArrowUpRight size={13} /></a>;
  };
  return <section className="financial-passport" aria-labelledby="passport-title">
    <div className="passport-top"><div><span className="passport-kicker"><Fingerprint size={17} />TRAVELFLOW · FINANCIAL PASSPORT</span>
      <h2 id="passport-title">出發前的金融準備，都在這裡。</h2></div></div>
    <div className="passport-route"><div><span>DESTINATION</span><strong>{m ? m.destination : "下一站，等你確認"}</strong>
      {m && <p>{m.departureDate} → {m.returnDate} · {missionDays(m)} 天 · {m.travelers.length} 人 · 距出發 {daysAway} 天</p>}</div><Plane size={32} strokeWidth={1.1} /></div>
    <div className="passport-stamps">{tasks.map(task => <div className={`passport-task ${task.status}`} key={task.id} data-testid={`passport-${task.id}`}>
      <div className="stamp-space">{task.status === "completed" ? <span className="passport-stamp" aria-label={`${LABELS[task.id]}已完成`}><Check size={19} />READY</span>
        : <span className="stamp-placeholder" aria-hidden="true">{task.id[0]}</span>}</div>
      <h3>{LABELS[task.id]}<small>{task.id}</small></h3><p>{task.detail}</p>
      {m && action(task.id, task.status === "completed")}
    </div>)}</div>
    <div className="passport-bottom"><div><span>PREPARATION SCORE</span><strong data-testid="preparation-score">{score}<small> / 100</small></strong></div>
      <div className="passport-progress"><div role="progressbar" aria-label="金融準備完成度" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${score}%` }} /></div></div></div>
  </section>;
}

function Budget({ state, m }: { state: DemoState; m: Mission }) {
  const budget = budgetSummary(m, state.wallet, state.market.spotSellE5);
  return <section className="panel" id="budget" aria-labelledby="budget-title"><h2 id="budget-title" className="section-label">預算</h2>
    {m.country === "JP" && m.budgetTwdMinor !== null && <BudgetGauge budgetTwdMinor={m.budgetTwdMinor} fixedTwdMinor={fixedCostTwdMinor(state)}
      days={missionDays(m)} people={m.travelers.length} rateE5={state.market.spotSellE5} />}
    <dl className="detail-list"><div><dt>總預算</dt><dd>{m.budgetTwdMinor === null ? "未設定" : `NT$${twd(m.budgetTwdMinor)}`}</dd></div>
      <div><dt>已支出（含機票）</dt><dd>NT${twd(m.spentTwdMinor)}</dd></div>
      <div><dt>可用資金（不動用預備金 NT${twd(state.wallet.reserveTwdMinor)}）</dt><dd>NT${twd(budget.availableFundsTwdMinor)}</dd></div></dl>
  </section>;
}

function Security({ m }: { m: Mission }) {
  const { busy, act } = useDemo();
  const [limit, setLimit] = useState(String(m.security.limitTwdMinor / 100));
  const valid = /^\d+$/.test(limit) && +limit >= 1000 && +limit <= 100000;
  const submit = (event: React.FormEvent) => { event.preventDefault(); if (valid) void act({ action: "configure-security", limitTwdMinor: +limit * 100 }); };
  return <form className="panel" id="security" aria-labelledby="security-title" onSubmit={submit}>
    <div className="panel-top"><h2 id="security-title" className="section-label">海外刷卡</h2>
      <span className={`status-pill ${m.security.overseasEnabled ? "success" : "warning"}`}>{m.security.overseasEnabled ? "已啟用" : "尚未啟用"}</span></div>
    <label className="field-label">單筆上限 NT$（1,000–100,000）<input type="number" min="1000" max="100000" value={limit} disabled={busy} onChange={event => setLimit(event.target.value)} /></label>
    <button className="button primary full-width" type="submit" disabled={busy || !valid}><ShieldCheck size={16} />{m.security.overseasEnabled ? "更新上限" : "啟用海外刷卡"}</button>
  </form>;
}

function Sources({ state }: { state: DemoState }) {
  const link = (source: { label: string; url: string }) => <a className="text-link" href={source.url} target="_blank" rel="noreferrer">{source.label}</a>;
  const days = TAIWAN_LEISURE.averageNights + 1;
  return <details className="panel sources"><summary>數據來源與假設</summary>
    <dl>
      <dt>{CURRENCIES[state.market.currency].name}匯率</dt><dd>{rateNote(state.market)}。伺服器每 30 秒更新，頁面每 10 秒同步；匯率一變，換匯方案、領鈔匯差與預算換算都會跟著重算。{link(state.market.source === "taifex" ? SOURCES.taifex : SOURCES.bot)}</dd>
      {state.mission?.country === "JP" ? <>
      <dt>每日現金需求 ¥{yen(DAILY_CASH_JPY)}／人</dt><dd>台灣旅客每趟飲食 ¥{yen(TAIWAN_LEISURE.foodJpy)}、交通 ¥{yen(TAIWAN_LEISURE.transportJpy)}、娛樂 ¥{yen(TAIWAN_LEISURE.entertainmentJpy)}，除以 {days} 天，乘以非無現金支付比例 {100 - CASHLESS_PERCENT}%。住宿與購物多為預付或刷卡，不列入。{link(SOURCES.jta)} {link(SOURCES.meti)}</dd>
      <dt>預填 {DEFAULT_NIGHTS} 晚與預算</dt><dd>台灣旅客觀光目的平均 {TAIWAN_LEISURE.averageNights} 泊、每人支出 ¥{yen(TAIWAN_LEISURE.totalJpy)}（不含機票），即每人每日 ¥{yen(DAILY_SPEND_JPY)}。{link(SOURCES.jta)}</dd>
      <dt>預算水準光譜</dt><dd>「一般」以平均為中心：下緣 ¥{yen(DAILY_ESSENTIALS_JPY)} 是平均的住宿、餐飲、交通合計，上緣取對稱距離。各項金額照平均比例換算，不是個別旅館或餐廳的價格。</dd></>
        : <><dt>每日現金</dt><dd>這個目的地沒有可引用的官方統計，每日現金由你在建立旅程時自行設定；預算水準光譜目前只有日本。</dd></>}
      <dt>保障缺口</dt><dd>刷卡附贈保險的對象與條件依保險證；頂級卡（無限、世界、極緻、商務御璽、尊榮）另含海外全程意外，其餘卡別僅搭機期間。部分聯名卡不適用，實際以華南銀行各卡別公告為準。{link(SOURCES.cardInsurance)} {link(SOURCES.cardInsuranceScope)} 補齊保費按公告 {PREMIUM_REFERENCE.days} 天 NT${PREMIUM_REFERENCE.twd} 依天數估算。{link(SOURCES.travelInsurance)} {link(SOURCES.medicalTransfer)}</dd>
      <dt>卡片海外手續費 {TERMS.cardFeeBps / 100}%、回饋 {TERMS.rewardBps / 100}%</dt><dd>{link(SOURCES.cardFee)} {link(SOURCES.cardReward)}</dd>
      <dt>換匯方案</dt><dd>方案 A 線上結購入外幣帳戶，匯率為即期賣出，領現鈔時另收現鈔與即期的匯差（最低 NT${twd(FX.cashOutMinFeeTwdMinor)}）。方案 B 以現鈔賣出匯率直接買現鈔，免手續費：日圓、美元可用外幣 ATM，其他幣別臨櫃，各分行庫存不一。只有現鈔牌價的幣別（韓元、越南盾、馬來幣、菲律賓披索、印尼盾）沒有方案 A。{link(SOURCES.fxFees)}</dd>
      <dt>仍為模擬</dt><dd>機票交易、錢包餘額，以及所有換匯、領鈔、投保與支付動作。Wallet 目前由模擬事件寫入，未來可改接華南信用卡消費紀錄。</dd>
    </dl>
  </details>;
}

export default function PlanPage() {
  const { state } = useDemo();
  if (!state) return null;
  const heading = <PageHeading art="fuji" eyebrow="BEFORE YOU GO" title="旅行計畫" />;
  if (!state.mission) return <>{heading}<NeedsMission /></>;
  return <div className="mission-dashboard">
    {heading}
    <Passport state={state} />
    <Protection key={state.mission.id} state={state} />
    <div className="preparation-cards"><Budget state={state} m={state.mission} /><Security key={state.mission.id} m={state.mission} /></div>
    <Sources state={state} />
  </div>;
}
