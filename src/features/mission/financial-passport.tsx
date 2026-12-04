"use client";

import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Check, Fingerprint, Plane } from "lucide-react";
import Link from "next/link";
import type { DemoState } from "@/domain/types";
import { financialPassport, missionDays } from "@/domain/mission";
import { twd } from "@/domain/format";

const labels = { pending: "尚未開始", in_progress: "處理中", needs_confirmation: "待你確認", completed: "已完成" };

export function FinancialPassport({ state, onBudgetReview }: { state: DemoState; onBudgetReview: () => void }) {
  const reduced = useReducedMotion();
  const { tasks, score } = financialPassport(state);
  const m = state.bankingJourney.mission;
  return <section className="financial-passport" aria-labelledby="passport-title">
    <div className="passport-top"><div><span className="passport-kicker"><Fingerprint size={17} />TRAVELFLOW · FINANCIAL PASSPORT</span>
      <h2 id="passport-title">為每一次出發，準備到位。</h2></div><span className="passport-edition">MOCK<br />EDITION 02</span></div>
    <div className="passport-route"><div><span>DESTINATION</span><strong>{m ? m.destination : "下一站，等你確認"}</strong>
      <p>{m ? `${m.departureDate} → ${m.returnDate} · ${missionDays(m)} 天 · ${m.travelers.length} 人` : "一筆交易，開啟專屬旅遊金融任務。"}</p></div><Plane size={32} strokeWidth={1.1} /></div>
    <div className="passport-stamps">{tasks.map(task => <div className={`passport-task ${task.status}`} key={task.id} data-testid={`passport-${task.id}`}>
      <div className="stamp-space">{task.status === "completed" ? <motion.span className="passport-stamp" initial={reduced ? false : { opacity: 0, scale: 1.45, rotate: -22 }}
        animate={{ opacity: 1, scale: 1, rotate: -9 }} transition={{ duration: reduced ? 0 : 0.35 }} aria-label={`${task.id} 已完成印章`}><Check size={19} />READY</motion.span>
        : <span className="stamp-placeholder" aria-hidden="true">{task.id.slice(0, 1)}</span>}</div>
      <h3>{task.id}<small>{task.label}</small></h3><span className="passport-status">{labels[task.status]}</span><p>{task.detail}</p>
      {m && task.id === "Budget" && task.status !== "completed" && <button className="passport-link" onClick={onBudgetReview}>確認配置 <ArrowUpRight size={13} /></button>}
      {m && task.id === "Exchange" && <Link href="/autopilot" className="passport-link">查看外幣準備<ArrowUpRight size={13} /></Link>}
      {m && task.id === "Protection" && <a href="#protection-preparation" className="passport-link">保障資訊清單<ArrowUpRight size={13} /></a>}
      {m && task.id === "Security" && <a href="#security-preparation" className="passport-link">海外交易準備<ArrowUpRight size={13} /></a>}
    </div>)}</div>
    <div className="passport-bottom"><div><span>PREPARATION SCORE</span><strong data-testid="preparation-score">{score}<small> / 100</small></strong></div>
      <div className="passport-progress"><div role="progressbar" aria-label="金融任務完成度" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${score}%` }} /></div><p>僅代表四項任務完成度，不代表旅遊安全性或信用評分。</p></div></div>
    {m && <div className="passport-ticket"><span>MISSION {m.id.slice(0, 8).toUpperCase()}</span><span>{m.budgetTwdMinor === null ? "BUDGET · 尚未設定" : `BUDGET · NT$${twd(m.budgetTwdMinor)}`}</span><span>SIMULATED · 非銀行正式服務</span></div>}
  </section>;
}
